import type { NetworkStatePayload } from './models';

// A discovery opens one billing session. The native reader performs the
// optional second dashboard read using that session's cookies.
export class AccountDiscovery {
  private link = '';
  private ssid = '';
  private bssid = '';
  private attempts = 0;
  private retryAt = 0;
  revision = 0;
  account = '';

  observeNetwork(network: NetworkStatePayload): boolean {
    if (network.state === 'Checking') return false;
    const link = JSON.stringify([
      network.adapterId, network.interfaceName, network.transport, network.physicalNetworkHandle || network.networkId,
      network.ip || [...(network.ipv6 ?? [])].sort(),
    ]);
    // A background snapshot can deliberately omit location-protected fields.
    const changed = link !== this.link
      || Boolean(this.ssid && network.ssid && this.ssid !== network.ssid)
      || Boolean(this.bssid && network.bssid && this.bssid !== network.bssid);
    if (changed) {
      this.link = link;
      this.ssid = '';
      this.bssid = '';
      this.reset();
    }
    this.ssid = network.ssid || this.ssid;
    this.bssid = network.bssid || this.bssid;
    return changed;
  }

  observeAccount(account?: string): boolean {
    const user = account?.trim().replace(/@campus$/, '');
    if (!user || user === '--' || user === '未登录' || user === this.account) return false;
    this.reset();
    this.account = user;
    return true;
  }

  reset() {
    this.account = '';
    this.revision++;
    this.retryAt = 0;
    this.attempts = 0;
  }

  begin(now: number): boolean {
    if (!this.link || this.attempts >= 2 || now < this.retryAt) return false;
    this.attempts++;
    // A missing session may be retried once. A dashboard response (even
    // when credentials cannot be used) closes this scope via complete().
    this.retryAt = now + 60_000;
    return true;
  }

  complete(user = this.account) {
    this.account = user;
    this.attempts = 2;
  }
}
