// Takes the lock of what `url` names, which only one tab of the browser holds
// at a time, and returns the function that lets it go, or null where another
// tab has it. With `shouldWait`, it waits until that one lets go. The browser
// takes the locks of tabs that close, reload or crash. Pages that aren't
// served securely have no locks, and get what they ask for.
export function takeLock(
  url: string,
  { shouldWait = false } = {}
): Promise<(() => void) | null> {
  return new Promise((resolve, reject) => {
    if (navigator.locks) {
      navigator.locks
        .request(url, { ifAvailable: !shouldWait }, lock => {
          if (lock) {
            // Held until this promise resolves:
            return new Promise<void>(release => resolve(release))
          } else {
            resolve(null)
          }
        })
        .catch(reject)
    } else {
      resolve(() => {})
    }
  })
}
