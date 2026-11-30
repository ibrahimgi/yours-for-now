// Photos stay in this browser for the demo (the class build has no file storage).
// Each is shrunk to 480 px so a few fit comfortably in local storage.
export function shrink(file, max = 480) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height))
      const c = document.createElement('canvas')
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k)
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
      URL.revokeObjectURL(img.src)
      resolve(c.toDataURL('image/jpeg', 0.82))
    }
    img.onerror = () => reject(new Error("That file isn't a photo we can read."))
    img.src = URL.createObjectURL(file)
  })
}
export function savePhotos(key, list) {
  try { localStorage.setItem(`yfn-photos-${key}`, JSON.stringify(list)); return true } catch { return false }
}
export function loadPhotos(key) {
  try { return JSON.parse(localStorage.getItem(`yfn-photos-${key}`) || '[]') } catch { return [] }
}
