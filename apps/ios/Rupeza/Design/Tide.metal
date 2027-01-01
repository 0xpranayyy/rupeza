#include <metal_stdlib>
using namespace metal;

// The light behind a screen, and the wave that changes it. When and how far is worked out in `Tide.swift`, in
// RupezaCore. Each light is six colours: cap, band, side, body, heart, glow.

static float3 tideColor(device const float *colors, int at) {
    return float3(colors[at * 3], colors[at * 3 + 1], colors[at * 3 + 2]);
}

// A pale heart to read on, colour around it, fading into the page. `at` is x from -1 to 1 and y from 0 to 1.
static float3 tideLight(
    float2 at, device const float *colors, int first, float level, float strength, float time, float3 page) {
    float x = at.x, y = at.y / level, breath = sin(time * 0.7) * 0.012;
    float top = y + 0.03 * x * x;
    float3 color = mix(tideColor(colors, first), tideColor(colors, first + 1), smoothstep(0.03, 0.2, top));
    color = mix(color, tideColor(colors, first + 3), smoothstep(0.155, 0.25, top));
    float glow = exp(-pow(x / 0.85, 2.0)) * exp(-pow((y - 0.235) / 0.04, 2.0));
    color = mix(color, tideColor(colors, first + 5), glow * 0.85);
    float side = smoothstep(0.45, 1.05, abs(x)) * exp(-pow((y - 0.36 - breath) / 0.14, 2.0));
    color = mix(color, tideColor(colors, first + 2), side);
    float heart = length(float2(x / (0.8 + breath), (y - 0.39) / 0.155));
    color = mix(color, tideColor(colors, first + 4), 1.0 - smoothstep(0.5, 1.3, heart));
    float fade = 1.0 - smoothstep(0.48, 0.76, y - 0.05 * x * x + breath);
    return mix(page, color, fade * strength);
}

[[ stitchable ]] half4 tide(
    float2 position, half4 current, float2 size, float time, float progress, float2 levels, float2 strengths,
    device const float *colors, int count) {
    float3 page = tideColor(colors, 12);
    float2 at = float2(position.x / size.x * 2.0 - 1.0, position.y / size.y);
    float3 color;
    if (progress >= 1.0) {
        color = tideLight(at, colors, 6, levels.y, strengths.y, time, page);
    } else {
        // Below zero is ahead of the wave, where the old light still is.
        float past = at.y - 0.15 * at.x * at.x - (1.2 - progress * 1.62);
        float lens = exp(-pow(past / 0.13, 2.0));
        float push = exp(-pow((past - 0.1) / 0.1, 2.0));
        float3 before = tideLight(
            at + float2(-at.x * 0.12, 0.085) * lens, colors, 0, levels.x, strengths.x, time, page);
        float3 after = tideLight(at - float2(0.0, 0.06 * push), colors, 6, levels.y, strengths.y, time, page);
        // A shadow falls on the old light just ahead. On a plain page there is nothing for it to fall on.
        color = before * (1.0 - 0.34 * strengths.x * exp(-pow((past + 0.085) / 0.05, 2.0)));
        color = mix(color, after, smoothstep(0.03, 0.27, past));
        float crest = smoothstep(0.0, 0.12, progress) * smoothstep(1.0, 0.82, progress);
        color = mix(color, tideColor(colors, 9), 0.85 * crest * exp(-pow(past / 0.045, 2.0)));
        color = mix(color, tideColor(colors, 10), 0.95 * crest * exp(-pow((past - 0.055) / 0.035, 2.0)));
        color = mix(color, tideColor(colors, 11), 0.8 * crest * exp(-pow((past - 0.135) / 0.05, 2.0)));
        color = mix(color, tideColor(colors, 8), 0.7 * crest * exp(-pow((past - 0.215) / 0.055, 2.0)));
    }
    // A little noise, too fine to see, so the fades have no steps in them.
    float grain = fract(sin(dot(position, float2(12.9898, 78.233))) * 43758.5453);
    return half4(half3(color + (grain - 0.5) / 170.0), 1.0h) * current.a;
}
