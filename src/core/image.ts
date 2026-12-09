// Reduz e comprime imagens enviadas do PC antes de guardar e mandar pela rede.
export async function compressImage(file: File, maxSide: number): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Escolha um arquivo de imagem (.png, .jpg ou .webp).')
  const bmp = await createImageBitmap(file)
  const k = Math.min(1, maxSide / Math.max(bmp.width, bmp.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bmp.width * k)
  canvas.height = Math.round(bmp.height * k)
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height)
  bmp.close()
  const webp = canvas.toDataURL('image/webp', 0.82)
  if (webp.startsWith('data:image/webp')) return webp
  // navegador sem WebP (Safari antigo): PNG para tokens (transparência), JPEG para mapas
  return maxSide <= 512 ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.85)
}

export function pickFile(accept: string): Promise<File | null> {
  return new Promise((res) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = accept
    input.onchange = () => res(input.files?.[0] ?? null)
    input.oncancel = () => res(null)
    input.click()
  })
}
