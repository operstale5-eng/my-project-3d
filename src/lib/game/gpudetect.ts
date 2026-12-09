// v203 GPU-детект: сообщить юзеру, если WebGL ушёл в софт-рендер
// (Neutralino/Chromium может включить SwiftShader на старых драй-
// верах — тогда игра «работает на CPU»). Выводим в консоль + HUD.
globalThis.__SR_GPU_INFO = null
export function detectGPU(): string {
  try {
    const c = document.createElement('canvas')
    const gl = (c.getContext('webgl2') || c.getContext('webgl')) as WebGL2RenderingContext | null
    if (!gl) return 'нет WebGL'
    const ext = gl.getExtension('WEBGL_debug_renderer_info')
    let name = 'GPU неизвестен'
    if (ext) {
      const v = (gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '') + ''
      name = v || name
    }
    const software = /swiftshader|software|basic render|llvmpipe|mesa offscreen/i.test(name)
    globalThis.__SR_GPU_INFO = { name, software }
    console.log('[gpu] v203 адаптер:', name, software ? '— СОФТ-РЕНДЕР (CPU!)' : '— аппаратный (GPU)')
    return software ? 'software' : 'hardware'
  } catch {
    return 'unknown'
  }
}

export function gpuBadge(): string | null {
  const info = globalThis.__SR_GPU_INFO as { name: string; software: boolean } | null
  if (!info || !info.software) return null
  return `GPU не задействован (${info.name.slice(0, 48)}) — игра на CPU. Обнови драйвер видеокарты / включи аппаратное ускорение в системе.`
}
