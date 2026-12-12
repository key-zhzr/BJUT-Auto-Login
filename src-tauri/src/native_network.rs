//! OS notifications supplement (never replace) the existing bounded polling.
use std::sync::{atomic::Ordering, Arc};

struct Context {
    state: Arc<crate::AppState>,
}

// These callbacks also fire for other adapters, route lifetimes and metrics.
// Let the scheduler read a single coherent snapshot outside the OS callback.
fn changed(context: &Context) {
    context.state.interface_dirty.store(true, Ordering::Release);
}

pub(crate) fn start(state: Arc<crate::AppState>) {
    let context = Context { state };
    let _ = std::thread::Builder::new()
        .name("network-notifications".into())
        .spawn(move || platform::listen(context));
}

#[derive(Default)]
pub(crate) struct ChangeFilter {
    pending: Option<serde_json::Value>,
}

impl ChangeFilter {
    pub(crate) fn pending(&self) -> bool {
        self.pending.is_some()
    }

    pub(crate) fn observe(
        &mut self,
        previous: &serde_json::Value,
        current: serde_json::Value,
    ) -> Option<&'static str> {
        // Keep only routing inputs. SSID reads can be protected, unavailable
        // during a background check or intentionally omitted by the cheap poll.
        let identity = |network: &serde_json::Value| {
            serde_json::json!([
                network["adapterId"],
                network["interfaceName"],
                network["transport"],
                network["ip"],
                crate::network_campus_ipv6(network),
                network["routeIp"],
                network["adapterRoutes"],
            ])
        };
        let next = identity(&current);
        if previous["state"] != "Checking" && identity(previous) == next {
            self.pending = None;
            return None;
        }
        // Confirm on the next tick. DHCP and transient inventory failures can
        // briefly return a missing adapter or an IPv6-only view of a dual link.
        if self.pending.as_ref() != Some(&next) {
            self.pending = Some(next);
            return None;
        }
        self.pending = None;
        Some(if previous["state"] == "Checking" {
            "网卡已稳定"
        } else if previous["adapterId"] != current["adapterId"]
            || previous["interfaceName"] != current["interfaceName"]
            || previous["transport"] != current["transport"]
        {
            "网卡切换"
        } else if crate::network_ip_observation_changed(
            previous["ip"].as_str(),
            current["ip"].as_str().unwrap_or_default(),
        ) {
            "IPv4 变化"
        } else if crate::network_campus_ipv6(previous) != crate::network_campus_ipv6(&current) {
            "IPv6 变化"
        } else {
            "路由或 DNS 变化"
        })
    }
}

pub(crate) fn observe_link(app: &tauri::AppHandle) -> serde_json::Value {
    #[cfg(target_os = "macos")]
    {
        // Avoid the DHCP and DNS detail queries used on the diagnostics page.
        let link = crate::macos_network::physical_identity_for(
            &crate::preferred_interface_for_app(app),
            crate::auth_stack_for_app(app),
        );
        serde_json::json!({
            "interfaceName": link.as_ref().map_or("", |v| v.interface.as_str()),
            "transport": link.as_ref().map_or("unknown", |v| v.transport.as_str()),
            "ip": link.as_ref().map_or("", |v| v.ipv4.as_str()),
            "ipv6": link.as_ref().map(|v| &v.ipv6),
            "routeIp": crate::route_source_ipv4("10.21.251.3:80"),
        })
    }
    #[cfg(not(target_os = "macos"))]
    crate::get_network_info(app.clone(), Some(false))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn repeated_route_events_and_one_bad_read_do_not_force_a_check() {
        let wifi = json!({"state":"Online","interfaceName":"Wi-Fi","ip":"10.1.0.2",
            "ssid":"campus","ipv6":["2001:da8:216::2","2001:da8:216::1"]});
        let poll = json!({"interfaceName":"Wi-Fi","ip":"10.1.0.2",
            "ipv6":["2001:da8:216::1","2001:da8:216::2"]});
        let mut watch = ChangeFilter::default();
        for _ in 0..100 {
            assert!(watch.observe(&wifi, poll.clone()).is_none());
        }
        assert!(watch.observe(&wifi, json!({})).is_none());
        assert!(watch.observe(&wifi, poll.clone()).is_none());
        assert!(!watch.pending());
        let mut switched = poll.clone();
        switched["interfaceName"] = json!("Ethernet");
        assert!(watch.observe(&wifi, switched.clone()).is_none());
        assert_eq!(watch.observe(&wifi, switched), Some("网卡切换"));
    }

    #[test]
    fn unfinished_check_can_recover_and_same_name_adapters_are_distinct() {
        let mut watch = ChangeFilter::default();
        let link = json!({"interfaceName":"Ethernet","ip":"10.0.0.2","adapterId":"a"});
        let mut previous = link.clone();
        previous["state"] = json!("Checking");
        assert_eq!(watch.observe(&previous, link.clone()), None);
        assert_eq!(watch.observe(&previous, link.clone()), Some("网卡已稳定"));
        previous["state"] = json!("Online");
        previous["adapterId"] = json!("b");
        assert_eq!(watch.observe(&previous, link.clone()), None);
        assert_eq!(watch.observe(&previous, link), Some("网卡切换"));
    }

    #[test]
    fn stable_address_loss_and_recovery_are_separate_changes() {
        let wifi = json!({"interfaceName":"wlan0","ip":"10.0.0.2"});
        let waiting = json!({"interfaceName":"wlan0","ip":""});
        let mut filter = ChangeFilter::default();
        for (from, to) in [(&wifi, &waiting), (&waiting, &wifi)] {
            assert!(filter.observe(from, to.clone()).is_none());
            assert_eq!(filter.observe(from, to.clone()), Some("IPv4 变化"));
        }
    }
}

#[cfg(target_os = "macos")]
mod platform {
    use super::*;
    use std::ffi::{c_char, c_void, CString};
    type Ref = *const c_void;
    #[repr(C)]
    struct StoreContext {
        version: isize,
        info: *mut c_void,
        retain: Option<unsafe extern "C" fn(Ref) -> Ref>,
        release: Option<unsafe extern "C" fn(Ref)>,
        description: Option<unsafe extern "C" fn(Ref) -> Ref>,
    }
    #[link(name = "CoreFoundation", kind = "framework")]
    extern "C" {
        fn CFStringCreateWithCString(allocator: Ref, text: *const c_char, encoding: u32) -> Ref;
        fn CFArrayCreate(allocator: Ref, values: *const Ref, count: isize, callbacks: Ref) -> Ref;
        fn CFRelease(value: Ref);
        fn CFRunLoopGetCurrent() -> Ref;
        fn CFRunLoopAddSource(run_loop: Ref, source: Ref, mode: Ref);
        fn CFRunLoopRun();
        static kCFTypeArrayCallBacks: u8;
        static kCFRunLoopDefaultMode: Ref;
    }
    #[link(name = "SystemConfiguration", kind = "framework")]
    extern "C" {
        fn SCDynamicStoreCreate(
            allocator: Ref,
            name: Ref,
            callback: Option<unsafe extern "C" fn(Ref, Ref, *mut c_void)>,
            context: *mut StoreContext,
        ) -> Ref;
        fn SCDynamicStoreSetNotificationKeys(store: Ref, keys: Ref, patterns: Ref) -> u8;
        fn SCDynamicStoreCreateRunLoopSource(allocator: Ref, store: Ref, order: isize) -> Ref;
    }
    unsafe extern "C" fn callback(_: Ref, _: Ref, info: *mut c_void) {
        let _ = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
            changed(&*(info as *const Context))
        }));
    }
    pub(super) fn listen(mut context: Context) {
        unsafe {
            let text = CString::new("BJUT-AL network changes").unwrap();
            let name = CFStringCreateWithCString(std::ptr::null(), text.as_ptr(), 0x08000100);
            let mut info = StoreContext {
                version: 0,
                info: (&mut context as *mut Context).cast(),
                retain: None,
                release: None,
                description: None,
            };
            let store = SCDynamicStoreCreate(std::ptr::null(), name, Some(callback), &mut info);
            CFRelease(name);
            if store.is_null() {
                return;
            }
            let strings = [
                "State:/Network/Global/IPv4",
                "State:/Network/Global/IPv6",
                "State:/Network/Global/DNS",
                "State:/Network/Interface/.*/IPv[46]",
                "State:/Network/Interface/.*/Link",
            ]
            .iter()
            .map(|s| {
                let text = CString::new(*s).unwrap();
                CFStringCreateWithCString(std::ptr::null(), text.as_ptr(), 0x08000100)
            })
            .collect::<Vec<_>>();
            let callbacks = std::ptr::addr_of!(kCFTypeArrayCallBacks).cast();
            let keys = CFArrayCreate(std::ptr::null(), strings.as_ptr(), 3, callbacks);
            let patterns = CFArrayCreate(std::ptr::null(), strings[3..].as_ptr(), 2, callbacks);
            let installed = SCDynamicStoreSetNotificationKeys(store, keys, patterns) != 0;
            CFRelease(keys);
            CFRelease(patterns);
            for text in strings {
                CFRelease(text);
            }
            if installed {
                let source = SCDynamicStoreCreateRunLoopSource(std::ptr::null(), store, 0);
                if !source.is_null() {
                    CFRunLoopAddSource(CFRunLoopGetCurrent(), source, kCFRunLoopDefaultMode);
                    CFRunLoopRun();
                    CFRelease(source);
                }
            }
            CFRelease(store);
        }
    }
}

#[cfg(target_os = "linux")]
mod platform {
    use super::*;
    pub(super) fn listen(context: Context) {
        unsafe {
            let socket = libc::socket(libc::AF_NETLINK, libc::SOCK_RAW, libc::NETLINK_ROUTE);
            if socket < 0 {
                return;
            }
            let mut address: libc::sockaddr_nl = std::mem::zeroed();
            address.nl_family = libc::AF_NETLINK as u16;
            address.nl_groups = 1 | 0x10 | 0x100 | 0x40 | 0x400;
            if libc::bind(
                socket,
                (&address as *const libc::sockaddr_nl).cast(),
                std::mem::size_of_val(&address) as u32,
            ) < 0
            {
                libc::close(socket);
                return;
            }
            let mut buffer = [0u8; 8192];
            loop {
                let count = libc::recv(socket, buffer.as_mut_ptr().cast(), buffer.len(), 0);
                if count <= 0 {
                    break;
                }
                changed(&context);
            }
            libc::close(socket);
        }
    }
}

#[cfg(target_os = "windows")]
mod platform {
    use super::*;
    use std::ffi::c_void;
    use windows::Win32::{
        Foundation::HANDLE, NetworkManagement::IpHelper::*, Networking::WinSock::AF_UNSPEC,
    };
    unsafe extern "system" fn interface(
        ctx: *const c_void,
        _: *const MIB_IPINTERFACE_ROW,
        _: MIB_NOTIFICATION_TYPE,
    ) {
        let _ = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
            changed(&*(ctx as *const Context))
        }));
    }
    unsafe extern "system" fn address(
        ctx: *const c_void,
        _: *const MIB_UNICASTIPADDRESS_ROW,
        _: MIB_NOTIFICATION_TYPE,
    ) {
        let _ = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
            changed(&*(ctx as *const Context))
        }));
    }
    unsafe extern "system" fn route(
        ctx: *const c_void,
        _: *const MIB_IPFORWARD_ROW2,
        _: MIB_NOTIFICATION_TYPE,
    ) {
        let _ = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
            changed(&*(ctx as *const Context))
        }));
    }
    pub(super) fn listen(context: Context) {
        unsafe {
            // Windows owns callbacks until process exit. Keep the single context
            // alive for that lifetime; never leave a dangling stack pointer.
            let ptr = Box::into_raw(Box::new(context)).cast::<c_void>();
            let mut handles = [HANDLE::default(); 3];
            let results = [
                NotifyIpInterfaceChange(
                    AF_UNSPEC,
                    Some(interface),
                    Some(ptr.cast_const()),
                    false,
                    &mut handles[0],
                ),
                NotifyUnicastIpAddressChange(
                    AF_UNSPEC,
                    Some(address),
                    Some(ptr.cast_const()),
                    false,
                    &mut handles[1],
                ),
                NotifyRouteChange2(
                    AF_UNSPEC,
                    Some(route),
                    ptr.cast_const(),
                    false,
                    &mut handles[2],
                ),
            ];
            if results.iter().all(|result| result.0 != 0) {
                drop(Box::from_raw(ptr as *mut Context));
            }
        }
    }
}
