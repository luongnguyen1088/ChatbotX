export function desktopNotificationsEnabled(): boolean {
  try {
    return (
      typeof Notification !== "undefined" &&
      Notification.permission === "granted" &&
      localStorage.getItem("chatbotx:desktop-notifications") === "true"
    )
  } catch {
    return false
  }
}
export function notifyDesktop(
  title: string,
  body: string,
  onClick: () => void,
  tag?: string,
) {
  if (!desktopNotificationsEnabled()) {
    return
  }
  try {
    const notification = new Notification(title, { body, tag })
    notification.onclick = () => {
      window.focus()
      onClick()
      notification.close()
    }
  } catch {
    /* Some mobile browsers expose Notification without a constructor. */
  }
}
