import { DefaultLoadingManager } from 'three/webgpu';

// The portable build keeps these same model, sound and texture bytes inside
// the page. A hosted build loads ordinary relative URLs, with no global hooks.
export function asset(url) {
  return globalThis.SUMIWARI_FILES?.get(url) ?? url;
}
export function loadFile(url) {
  return fetch(asset(url));
}
if (globalThis.SUMIWARI_FILES) DefaultLoadingManager.setURLModifier(asset);

