import { createXRStore } from '@react-three/xr';

/**
 * Shared WebXR session store tuned for Apple Vision Pro (`transientPointer` gaze+pinch)
 * while staying compatible with controller-based VR headsets (Meta Quest, PCVR).
 * Hand tracking is disabled by default to avoid Safari's secondary privacy consent modal.
 */
export const xrStore = createXRStore({
  transientPointer: true,
  controller: true,
  hand: false,
  emulate: false,
  offerSession: false,
});

export async function isWebXRSupported(): Promise<boolean> {
  if (typeof navigator === 'undefined') return false;
  const xr = (navigator as Navigator & { xr?: XRSystem }).xr;
  if (!xr || typeof xr.isSessionSupported !== 'function') return false;
  try {
    return await xr.isSessionSupported('immersive-vr');
  } catch {
    return false;
  }
}

export async function enterBabelVR(): Promise<{ ok: boolean; message?: string }> {
  if (typeof window !== 'undefined' && !window.isSecureContext) {
    return {
      ok: false,
      message: 'WebXR 需在 HTTPS 安全上下文中启动（Apple Vision Pro Safari）',
    };
  }
  const supported = await isWebXRSupported();
  if (!supported) {
    return {
      ok: false,
      message: '请在 Apple Vision Pro 或支持 WebXR 的头显中通过 HTTPS 打开',
    };
  }
  try {
    const session = await xrStore.enterVR();
    if (!session) {
      return {
        ok: false,
        message: '未能开启 VR 会话，请确认头显权限后重试',
      };
    }
    return { ok: true };
  } catch {
    return {
      ok: false,
      message: 'VR 会话已取消或当前设备暂不支持 immersive-vr',
    };
  }
}
