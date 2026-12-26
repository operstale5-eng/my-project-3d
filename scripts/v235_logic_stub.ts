// v235_logic_stub.ts — заглушка gltfLoaders для теста логики lootglb.ts
// в Node: загрузчик не качает, а складывает запросы в pending;
// тест «завершает» загрузку вручную (finish(url, scene)).
export const pending: { url: string; ok: (g: { scene: unknown }) => void }[] = []

export function getGLTFLoader() {
  return {
    load(url: string, onOk: (g: { scene: unknown }) => void) {
      pending.push({ url, ok: onOk })
    },
  }
}
