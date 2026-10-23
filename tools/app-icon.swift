// Draws the app's icon or launch image: the site's paw (src/util.js PAW) in white on black, no alpha.
//   swift tools/app-icon.swift <out.png> [size=1024] [paw width as a share of the size=0.6]
import Foundation
import CoreGraphics
import ImageIO
import UniformTypeIdentifiers

let args = CommandLine.arguments
guard args.count >= 2 else { print("usage: swift tools/app-icon.swift <out.png> [size] [share]"); exit(1) }
let size = args.count > 2 ? Int(args[2]) ?? 1024 : 1024
let share = args.count > 3 ? Double(args[3]) ?? 0.6 : 0.6

let ctx = CGContext(data: nil, width: size, height: size, bitsPerComponent: 8, bytesPerRow: 0,
                    space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
ctx.setFillColor(CGColor(srgbRed: 0, green: 0, blue: 0, alpha: 1))
ctx.fill(CGRect(x: 0, y: 0, width: size, height: size))

// The paw's shapes in its 32-unit box (y grows downward there): the pad and four toes.
let shapes: [(cx: Double, cy: Double, rx: Double, ry: Double)] = [
    (16, 20.5, 5.6, 4.6), (9.2, 13.6, 2.4, 2.4), (13.4, 9.6, 2.4, 2.4), (18.6, 9.6, 2.4, 2.4), (22.8, 13.6, 2.4, 2.4),
]
let (minX, maxX, minY, maxY) = (6.8, 25.2, 7.2, 25.1) // its extent
let unit = Double(size) * share / (maxX - minX)
let ox = Double(size) / 2 - (minX + maxX) / 2 * unit, oy = Double(size) / 2 - (minY + maxY) / 2 * unit
ctx.setFillColor(CGColor(srgbRed: 1, green: 1, blue: 1, alpha: 1))
for s in shapes {
    let x = ox + (s.cx - s.rx) * unit, top = oy + (s.cy - s.ry) * unit
    ctx.fillEllipse(in: CGRect(x: x, y: Double(size) - top - 2 * s.ry * unit, width: 2 * s.rx * unit, height: 2 * s.ry * unit))
}

let url = URL(fileURLWithPath: args[1])
let dest = CGImageDestinationCreateWithURL(url as CFURL, UTType.png.identifier as CFString, 1, nil)!
CGImageDestinationAddImage(dest, ctx.makeImage()!, nil)
guard CGImageDestinationFinalize(dest) else { print("could not write \(url.path)"); exit(1) }
print(url.path)
