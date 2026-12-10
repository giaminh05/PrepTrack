export const labelInches = { width: 2.25, height: 1.25 }

const pointsPerInch = 72
const pageWidth = labelInches.width * pointsPerInch
const pageHeight = labelInches.height * pointsPerInch
const pixelsPerPoint = 4
const margin = 5
const contentWidth = pageWidth - margin * 2

export type LabelText = {
  item: string
  quantity: string
  reference: string
  maker: string
  prepared: { heading: string; date: string }
  useBy: { heading: string; date: string }
}

function drawingFont(size: number, weight: number) {
  return `${weight} ${size}px Manrope, Arial, sans-serif`
}

function drawLabel(canvas: HTMLCanvasElement, text: LabelText) {
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Label rendering is unavailable')
  context.scale(pixelsPerPoint, pixelsPerPoint)
  context.fillStyle = '#fff'
  context.fillRect(0, 0, pageWidth, pageHeight)
  context.fillStyle = '#000'
  context.textBaseline = 'top'

  context.font = drawingFont(12, 800)
  const words = text.item.trim().split(/\s+/)
  let lineEnd = 1
  while (lineEnd < words.length && context.measureText(words.slice(0, lineEnd + 1).join(' ')).width <= contentWidth) {
    lineEnd++
  }
  context.fillText(words.slice(0, lineEnd).join(' '), margin, 5, contentWidth)
  const secondLine = words.slice(lineEnd).join(' ')
  if (secondLine) context.fillText(secondLine, margin, 18, contentWidth)

  const stockTop = secondLine ? 33 : 24
  context.font = drawingFont(8, 650)
  const referenceWidth = Math.min(context.measureText(text.reference).width, contentWidth / 3)
  context.textAlign = 'right'
  context.fillText(text.reference, pageWidth - margin, stockTop + 2, contentWidth / 3)
  context.textAlign = 'left'
  context.font = drawingFont(11, 800)
  context.fillText(text.quantity, margin, stockTop, contentWidth - referenceWidth - 4)
  context.font = drawingFont(8.5, 600)
  context.fillText(text.maker, margin, stockTop + 14, contentWidth)

  context.fillRect(margin, 61, contentWidth, 0.5)
  for (const [field, left] of [[text.prepared, margin], [text.useBy, margin + contentWidth / 2]] as const) {
    context.font = drawingFont(7.5, 650)
    context.fillText(field.heading, left, 65, contentWidth / 2 - 3)
    context.font = drawingFont(9.5, 800)
    context.fillText(field.date, left, 75, contentWidth / 2 - 3)
  }
}

// The page embeds the rendered label once at its physical size in PDF points.
function singlePagePdf(image: Uint8Array<ArrayBuffer>, width: number, height: number) {
  const encoder = new TextEncoder()
  const chunks: BlobPart[] = []
  const offsets = [0]
  let length = 0
  function write(part: string | Uint8Array<ArrayBuffer>) {
    const bytes = typeof part === 'string' ? encoder.encode(part) : part
    chunks.push(bytes)
    length += bytes.byteLength
  }
  function object(body: string, stream?: Uint8Array<ArrayBuffer>) {
    const number = offsets.length
    offsets.push(length)
    write(`${number} 0 obj\n${body}\n`)
    if (stream) {
      write('stream\n')
      write(stream)
      write('\nendstream\n')
    }
    write('endobj\n')
  }

  write('%PDF-1.4\n%âãÏÓ\n')
  object('<< /Type /Catalog /Pages 2 0 R >>')
  object('<< /Type /Pages /Kids [3 0 R] /Count 1 >>')
  object(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}]\n` +
    '/Resources << /XObject << /Label 4 0 R >> >> /Contents 5 0 R >>')
  object(`<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height}\n` +
    `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${image.byteLength} >>`, image)
  const content = encoder.encode(`q\n${pageWidth} 0 0 ${pageHeight} 0 0 cm\n/Label Do\nQ\n`)
  object(`<< /Length ${content.byteLength} >>`, content)
  const startXref = length
  write(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`)
  for (const offset of offsets.slice(1)) write(`${String(offset).padStart(10, '0')} 00000 n \n`)
  write(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${startXref}\n%%EOF\n`)
  return new Blob(chunks, { type: 'application/pdf' })
}

export async function makeLabelDocument(text: LabelText) {
  const sample = [text.item, text.maker, text.prepared.heading, text.useBy.heading].join(' ')
  await document.fonts?.load('700 12px Manrope', sample).catch(() => [])
  const canvas = document.createElement('canvas')
  canvas.width = pageWidth * pixelsPerPoint
  canvas.height = pageHeight * pixelsPerPoint
  drawLabel(canvas, text)

  const preview = canvas.toDataURL('image/jpeg', 0.98)
  if (!preview.startsWith('data:image/jpeg;base64,')) throw new Error('Label image encoding is unavailable')
  const bytes = Uint8Array.from(atob(preview.split(',')[1]), character => character.charCodeAt(0))
  return { preview, pdf: singlePagePdf(bytes, canvas.width, canvas.height) }
}
