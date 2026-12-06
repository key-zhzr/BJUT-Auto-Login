export interface SettingItemCopy {
  title: string;
  description: string;
}

/** 设置页文案：保留必要提示，删除冗余说明以保持桌面端与移动端简洁。 */
export const SETTINGS_COPY = {
  pageTitle: '设置',
  pageDescription: '',
  groups: {
    appearance: '外观',
    interface: '界面与托盘',
    interfaceMobile: '界面选项',
    automation: '自动化',
    networkSecurity: '网络与安全',
    androidNotifications: 'Android 通知',
    permissions: {
      title: '权限健康',
      description: '',
    },
    profiles: {
      title: '网络配置档案',
      description: '',
    },
    usage: '用量提醒',
    trafficStats: '设备流量统计',
    advanced: '数据与维护',
    updates: '更新',
  },
  items: {
    'setting-theme': {
      title: '界面主题',
      description: '',
    },
    'setting-color-mode': {
      title: '明暗模式',
      description: '',
    },
    'setting-accent-color': {
      title: '强调色',
      description: '',
    },
    'setting-auto-login': {
      title: '后台自动登录',
      description: '',
    },
    'setting-wifi-change-detect': {
      title: 'Wi-Fi 变更检测',
      description: '',
    },
    'setting-autostart': {
      title: '开机自启动',
      description: '',
    },
    'setting-check-interval': {
      title: '前台检测间隔（秒）',
      description: '',
    },
    'setting-check-interval-bg': {
      title: '后台检测间隔（秒）',
      description: '',
    },
    'setting-vpn-compatibility': {
      title: 'VPN 共存兼容等级',
      description: '',
    },
    'btn-manage-whitelist': {
      title: 'Wi-Fi 白名单',
      description: '',
    },
    'btn-manage-blacklist': {
      title: 'Wi-Fi 黑名单',
      description: '',
    },
    'setting-android-notification-mode': {
      title: '通知方式',
      description: '常驻通知同步显示检测与登录状态',
    },
    'setting-android-notify-network-status': {
      title: '网络状态',
      description: '',
    },
    'setting-android-notify-login-results': {
      title: '自动登录结果',
      description: '',
    },
    'setting-android-notify-usage-alerts': {
      title: '余额与流量提醒',
      description: '',
    },
    'setting-android-notify-background-errors': {
      title: '后台异常',
      description: '',
    },
    'setting-usage-alerts': {
      title: '启用用量提醒',
      description: '',
    },
    'setting-balance-threshold': {
      title: '余额提醒线（元）',
      description: '',
    },
    'setting-flow-threshold': {
      title: '流量提醒线（GB）',
      description: '',
    },
    'setting-more-options': {
      title: '更多控制台选项',
      description: '显示手动选号与认证方式',
    },
    'setting-macos-dock': {
      title: '在程序坞显示图标',
      description: '',
    },
    'setting-update-channel': {
      title: '更新通道',
      description: '',
    },
    'setting-auto-check-updates': {
      title: '自动检查更新',
      description: '',
    },
    'setting-update-check-interval': {
      title: '检查频率',
      description: '',
    },
    'setting-log-level': {
      title: '日志详细等级',
      description: '',
    },
    'btn-export-config': {
      title: '配置导入/导出',
      description: '',
    },
    'btn-quit-app': {
      title: '退出应用',
      description: '',
    },
  } satisfies Record<string, SettingItemCopy>,
  about: {
    eyebrow: '关于',
    title: 'BJUT Auto Login',
    description: '北京工业大学校园网自动登录与计费助手',
    privacy: '凭据仅加密存本机',
    nature: '开源第三方工具',
    note: '仅连接校园网、计费系统、GitHub 更新及本地路由器；敏感字段不写入日志。',
  },
} as const;
