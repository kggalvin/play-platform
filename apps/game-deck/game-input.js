// Loaded by the fork only. All three original clients use captureInput.
// Only an admitted frame with a live, opted-in camera can borrow video.
import {captureInput as nativeCapture} from '/source/inputs.js'
export {getInput, setInput, inputError} from '/source/inputs.js'

export async function captureInput(kind, defaults, device) {
  if (kind === 'video' && window.deckVideo) return window.deckVideo()
  return nativeCapture(kind, defaults, device)
}
