#include "chrome.h"

#include <algorithm>
#include <cmath>

namespace terra {

namespace {

namespace pixel = gea::framework::graphics::pixel;

constexpr int kTickStep = 5;

// A rounded corner repeats the same pixel-centre distances on both sides
// and in every strip. GCC folds the common radii into read-only data.
#if defined(__GNUC__) && !defined(__clang__) && defined(__XTENSA__)
constexpr int kCornerLimit = 32;
struct CornerInsets {
	float inset[kCornerLimit * (kCornerLimit + 1) / 2]{};
	constexpr CornerInsets() {
		int i = 0;
		for (int r = 1; r <= kCornerLimit; ++r) {
			for (int y = 0; y < r; ++y) {
				const float d = y + 0.5f;
				inset[i++] = r - __builtin_sqrtf(r * r - d * d);
			}
		}
	}
};
constexpr CornerInsets kCorners{};
#endif

inline float cornerInset(int radius, int y)
{
#if defined(__GNUC__) && !defined(__clang__) && defined(__XTENSA__)
	if (radius <= kCornerLimit)
		return kCorners.inset[radius * (radius - 1) / 2 + y];
#endif
	const float dy = y + 0.5f;
	return radius - std::sqrt(float(radius) * radius - dy * dy);
}

// RGB565 boards take the cheap 5-bit blend; other formats the engine's blend.
void blendRun(Pixel *row, int from, int to, Pixel colour, int alpha)
{
	if constexpr (sizeof(Pixel) == 2) {
		const std::uint16_t tint = pixel::toRgb565(colour);
		const int weight = (alpha + 4) >> 3;
		const auto blend = [&](Pixel p) { return pixel::fromRgb565(blend565(pixel::toRgb565(p), tint, weight)); };
		int x = from;
		if (x < to && (x & 1)) { row[x] = blend(row[x]); ++x; }
		for (; x + 1 < to; x += 2) {
			const auto a = row[x], b = row[x + 1];
			const Pixel first = blend(a);
			row[x] = first;
			row[x + 1] = a == b ? first : blend(b);
		}
		if (x < to) row[x] = blend(row[x]);
	} else {
		for (int x = from; x < to; ++x) row[x] = pixel::blendNative(colour, row[x], alpha);
	}
}

}  // namespace

void Overlays::addPanel(const Panel &panel)
{
	if (count_ < kCapacity && panel.alpha > 0) panels_[count_++] = panel;
}

void Overlays::addTape(const Tape &tape)
{
	const Pixel white = pixel::nativeColor(255, 255, 255);
	const int first = static_cast<int>(std::ceil((tape.heading - tape.halfSpan) / kTickStep)) * kTickStep;

	for (int bearing = first; bearing <= tape.heading + tape.halfSpan; bearing += kTickStep) {
		const float offset = static_cast<float>(bearing) - tape.heading;
		const float edge = std::fabs(offset) / tape.halfSpan;
		const int step = ((bearing % 360) + 360) % 360;
		const int length = step % 45 == 0 ? 7 : (step % 15 == 0 ? 5 : 3);
		const float strength = (length > 3 ? 0.95f : 0.5f) * (1.0f - edge * edge);
		const int x = tape.centerX + static_cast<int>(std::lround(offset * tape.pxPerDegree));
		addPanel({x, tape.top, 1, length, 0, white, static_cast<int>(strength * static_cast<float>(tape.alpha))});
	}
}

int Overlays::pick(int left, int right, const Panel **picked) const
{
	int count = 0;
	for (int i = 0; i < count_; ++i) {
		const Panel &panel = panels_[i];
		if (panel.x < right && panel.x + panel.width > left) picked[count++] = &panel;
	}
	return count;
}

void blendPanelRow(Pixel *row, int y, int left, int right, const Panel &panel, int origin)
{
	if (y < panel.y || y >= panel.y + panel.height) return;

	// Most strips lie entirely inside the plate, including on rounded rows.
	const int x0 = std::max(left, panel.x);
	const int x1 = std::min(right, panel.x + panel.width);
	if (x0 >= x1) return;
	if ((y >= panel.y + panel.radius && y < panel.y + panel.height - panel.radius) ||
	    (x0 >= panel.x + panel.radius && x1 <= panel.x + panel.width - panel.radius)) {
		blendRun(row, x0, x1, panel.colour, panel.alpha);
		return;
	}

	// Distance into a corner's circle, measured at the pixel centre.
	const int d = std::min(y - panel.y, panel.y + panel.height - 1 - y);
	const float inset = cornerInset(panel.radius, panel.radius - 1 - d);

	// Whole pixels inside, plus an antialiased pixel at each rounded edge.
	// Round in display coordinates so changing the worker split cannot
	// change the coverage of an antialiased edge by one alpha step.
	const float edgeLeft = static_cast<float>(panel.x + origin) + inset;
	const float edgeRight = static_cast<float>(panel.x + origin + panel.width) - inset;
	const int l = static_cast<int>(edgeLeft), r = static_cast<int>(edgeRight);
	const int innerLeft = l + (edgeLeft > l) - origin;
	const int innerRight = r - (edgeRight < r) - origin;
	const int edgeAlpha = static_cast<int>(static_cast<float>(panel.alpha) * (static_cast<float>(innerLeft + origin) - edgeLeft));
	const auto run = [&](int from, int to, int alpha) {
		if (from < right && to > left)
			blendRun(row, from < left ? left : from, to > right ? right : to, panel.colour, alpha);
	};

	run(innerLeft, innerRight, panel.alpha);
	if (edgeAlpha > 0) {
		run(innerLeft - 1, innerLeft, edgeAlpha);
		run(innerRight, innerRight + 1, edgeAlpha);
	}
}

}  // namespace terra
