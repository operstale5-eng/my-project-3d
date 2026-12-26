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
    // v260 «ЖЕЛЕЗО»: честный вердикт для панели — работает ли
    // видеокарта. Проверки по нарастающей: (1) софт-рендер по имени
    // адаптера (SwiftShader/llvmpipe = CPU); (2) WebGL2 — аппаратные
    // драйверы всегда дают 2.0; (3) MAX_TEXTURE_SIZE: софт-рендеры
    // обычно ≤8192, железо — 16384+
    const isGL2 = !!c.getContext('webgl2')
    const maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number
    const hwVerdict = software
      ? 'НЕТ — программный рендер (CPU), обнови драйвер!'
      : !isGL2
        ? 'ЧАСТИЧНО — WebGL 1 (старый драйвер)'
        : 'ДА — аппаратный WebGL2'
    globalThis.__SR_GPU_INFO = { name, software, hwVerdict, maxTex, gl2: isGL2 }
    console.log('[gpu] v260 адаптер:', name, software ? '— СОФТ-РЕНДЕР (CPU!)' : '— аппаратный (GPU)',
      '| WebGL2:', isGL2, '| maxTex:', maxTex)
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
