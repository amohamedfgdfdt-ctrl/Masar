/* Test stub for @capacitor/local-notifications in e2e native-UI screenshots. */
export const LocalNotifications = {
  checkPermissions: () => Promise.resolve({ display: 'granted' }),
  requestPermissions: () => Promise.resolve({ display: 'granted' }),
  checkExactNotificationSetting: () => Promise.resolve({ exact_alarm: 'granted' }),
  changeExactNotificationSetting: () => Promise.resolve(),
  createChannel: () => Promise.resolve(),
  getPending: () => Promise.resolve({ notifications: [] }),
  cancel: () => Promise.resolve(),
  schedule: () => Promise.resolve()
};
