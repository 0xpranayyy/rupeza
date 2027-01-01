import RupezaCore
import SwiftUI

/// An R whose top stroke runs on past it, the way letters share a headline in Hindi.
struct Mark: Shape {
    func path(in box: CGRect) -> Path {
        var path = Path()
        path.move(to: CGPoint(x: 20, y: 24))
        path.addLine(to: CGPoint(x: 94, y: 24))
        path.move(to: CGPoint(x: 26, y: 24))
        path.addLine(to: CGPoint(x: 26, y: 86))
        path.move(to: CGPoint(x: 26, y: 31))
        path.addLine(to: CGPoint(x: 47, y: 31))
        path.addArc(
            center: CGPoint(x: 47, y: 45.5), radius: 14.5, startAngle: .degrees(-90), endAngle: .degrees(90),
            clockwise: false)
        path.addLine(to: CGPoint(x: 26, y: 60))
        path.move(to: CGPoint(x: 48, y: 60))
        path.addLine(to: CGPoint(x: 67, y: 86))
        let scale = min(box.width, box.height) / 100
        return path.strokedPath(StrokeStyle(lineWidth: 12)).applying(CGAffineTransform(scaleX: scale, y: scale))
    }
}
