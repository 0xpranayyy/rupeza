import type { PropsWithChildren } from 'react';
import { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';

/**
 * Everyday things around an Indian payment, drawn from one kit: a single ink
 * line, flat fills, and depth pushed up and to the right.
 */
export const INK = '#17120F';
const PAPER = '#FFF9EC';
const CREAM = '#FBE7AE';
const RED = '#DE4A38';
const YELLOW = '#F9D65A';
const GREEN = '#3E9B5F';
const BLUE = '#6FB9E6';
const STEEL = '#C6CBD1';
const STEEL_DARK = '#8D949D';
const CHARCOAL = '#4A4848';
const CHARCOAL_DARK = '#343232';
const TEA = '#C8793A';

interface Placed {
  x?: number;
  y?: number;
  scale?: number;
  rotate?: number;
}

function Place({ x = 0, y = 0, scale = 1, rotate = 0, children }: PropsWithChildren<Placed>) {
  return (
    <G
      transform={`translate(${x} ${y}) rotate(${rotate}) scale(${scale})`}
      stroke={INK}
      strokeWidth={2.4}
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      {children}
    </G>
  );
}

function Block({
  x,
  y,
  w,
  h,
  dx,
  dy,
  front,
  side,
  top,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  dx: number;
  dy: number;
  front: string;
  side: string;
  top: string;
}) {
  return (
    <>
      <Path d={`M${x + w} ${y}l${dx} ${-dy}v${h}l${-dx} ${dy}z`} fill={side} />
      <Path d={`M${x} ${y}l${dx} ${-dy}h${w}l${-dx} ${dy}z`} fill={top} />
      <Rect x={x} y={y} width={w} height={h} fill={front} />
    </>
  );
}

export function Coin({ face = YELLOW, edge = '#D99A24', ...place }: Placed & { face?: string; edge?: string }) {
  return (
    <Place {...place}>
      <Path d="M-24 0v8c0 7 11 13 24 13s24-6 24-13V0z" fill={edge} />
      <Path d="M-15 16v5M-5 19.5v5M6 19.5v5M16 16v5" transform="translate(0 -4)" strokeWidth={1.8} />
      <Ellipse cx={0} cy={0} rx={24} ry={13} fill={face} />
      <Path d="M-7 -5.5H8M-10 -1.5H8M-3 -5.5C6 -5.5 6 1.5 -3 1.5H-6L4 7" fill="none" strokeWidth={2.2} />
    </Place>
  );
}

/** A coin seen face-on, for when it is the subject. */
export function BigCoin(place: Placed) {
  return (
    <Place {...place}>
      <Circle cx={7} cy={-4} r={50} fill="#D99A24" />
      <Circle cx={0} cy={0} r={50} fill={YELLOW} />
      <Circle cx={0} cy={0} r={40} fill="none" strokeWidth={1.8} />
      <Path
        d="M-11 -21H20M-22 -8H20M-3 -21C16 -21 16 5 -3 5H-11L12 24"
        fill="none"
        strokeWidth={6}
        strokeLinecap="butt"
        strokeLinejoin="miter"
      />
    </Place>
  );
}

export function ChaiGlass({ steam = true, empty = false, ...place }: Placed & { steam?: boolean; empty?: boolean }) {
  return (
    <Place {...place}>
      <Path d="M-21 -34 -15 34c.6 6 29.4 6 30 0L21 -34z" fill="#EAF4F2" fillOpacity={0.55} />
      {empty ? (
        <Path d="M-15.7 28 -15 34c.6 6 29.4 6 30 0l.6 -6c-1 5 -30 5 -31.3 0z" fill={TEA} />
      ) : (
        <>
          <Path d="M-19.7 -20 -15 34c.6 6 29.4 6 30 0L19.7 -20z" fill={TEA} />
          <Ellipse cx={0} cy={-20} rx={19.7} ry={5} fill="#E2A265" />
        </>
      )}
      <Path d="M-12.5 -6 -9.5 32M-4 -4 -3 34M4 -4 3 34M12.5 -6 9.5 32" strokeWidth={1.5} fill="none" />
      <Ellipse cx={0} cy={-34} rx={21} ry={5.5} fill="none" />
      {steam && !empty ? <Path d="M-8 -46c-6 -7 6 -10 0 -18M6 -48c-6 -7 6 -10 0 -18" fill="none" /> : null}
    </Place>
  );
}

const QR_CELLS =
  'M42 14h6v6h-6zM54 14h6v12h-6zM42 26h6v6h-6zM30 42h6v6h-6zM42 38h12v6H42zM18 42h6v6h-6zM60 38h12v6H60zM42 50h6v12h-6zM54 50h6v6h-6zM66 50h6v12h-6zM54 62h6v6h-6zM42 68h6v6h-6zM66 68h6v6h-6zM30 54h6v6h-6z';

/** The counter-top QR stand. The pattern is decorative and does not scan. */
export function Standee({ band = RED, ...place }: Placed & { band?: string }) {
  return (
    <Place {...place}>
      <Block x={-12} y={132} w={114} h={10} dx={26} dy={14} front={STEEL} side={STEEL_DARK} top="#E3E6E9" />
      <Path d="M90 0l9 -6v128l-9 6z" fill={band} />
      <Path d="M0 0l9 -6h90l-9 6z" fill="#F28A78" />
      <Rect x={0} y={0} width={90} height={130} fill={PAPER} />
      <Path d="M0 0h90v26H0z" fill={band} />
      <Path d="M18 13h34M60 13h12" stroke={PAPER} strokeWidth={4.5} />
      <G transform="translate(0 28)">
        <G fill="none" strokeWidth={5} strokeLinejoin="miter">
          <Path d="M14.5 14.5h17v17h-17zM58.5 14.5h17v17h-17zM14.5 58.5h17v17h-17z" />
        </G>
        <Path d="M21 21h4v4h-4zM65 21h4v4h-4zM21 65h4v4h-4z" fill={INK} strokeWidth={1} />
        <Path d={QR_CELLS} fill={INK} stroke="none" />
      </G>
    </Place>
  );
}

/** The little speaker that calls out payments at a shop counter. */
export function Soundbox(place: Placed) {
  return (
    <Place {...place}>
      <Path d="M62 -4 64 -52c0 -4 7 -4 7 0L73 -8" fill={INK} />
      <Block x={0} y={0} w={78} h={104} dx={24} dy={14} front={CHARCOAL} side={CHARCOAL_DARK} top="#6A6767" />
      <Ellipse cx={39} cy={42} rx={27} ry={31} fill={CHARCOAL_DARK} />
      <Path d="M22 24h34M16 32h46M13 40h52M13 48h52M16 56h46M22 64h34" strokeWidth={2} />
      <Rect x={11} y={84} width={13} height={10} fill={RED} />
      <Rect x={24} y={84} width={13} height={10} fill={GREEN} />
      <Rect x={37} y={84} width={13} height={10} fill={BLUE} />
      <Circle cx={65} cy={89} r={4} fill={YELLOW} />
      <Path d="M86 8l9 -5v26l-9 5z" fill={RED} />
    </Place>
  );
}

export function Rickshaw(place: Placed) {
  return (
    <Place {...place}>
      <Path d="M36 42h70v36H36z" fill={BLUE} />
      <Path d="M112 46h29l10 32 -12 30h-27z" fill="#BFE3F5" />
      <Path d="M112 74h16v10h-16zM118 84v22" fill={CHARCOAL} />
      <Path d="M132 78l12 6M144 84l4 22" fill="none" strokeWidth={3.5} />
      <Path d="M14 78h98v28h26l12 -28h12c16 4 26 20 28 42H14z" fill={GREEN} />
      <Path d="M14 90h98M152 92h26" stroke={YELLOW} strokeWidth={5} />
      <Path d="M14 78C11 44 20 22 42 20h88c14 0 21 9 25 22l9 36h-14L141 46h-29v32H98V46H40v32z" fill={YELLOW} />
      <Path d="M14 78c-1 -12 0 -23 3 -32h23v32z" fill="#E9BB34" />
      <Path d="M58 20v-6h44v6" fill={RED} />
      <Circle cx={184} cy={96} r={6} fill={PAPER} />
      <Path d="M22 120a24 24 0 0 1 48 0zM138 120a22 22 0 0 1 46 0z" fill="#2C7A48" />
      {[46, 161].map((cx) => (
        <G key={cx}>
          <Circle cx={cx} cy={122} r={18} fill={CHARCOAL_DARK} />
          <Circle cx={cx} cy={122} r={8} fill={STEEL} />
        </G>
      ))}
      <Path d="M8 114H-2v6h14" fill={STEEL} />
    </Place>
  );
}

export function Padlock(place: Placed) {
  return (
    <Place {...place}>
      <Path d="M-34 0v-26a34 34 0 0 1 68 0V0H18v-26a18 18 0 0 0 -36 0V0z" fill={STEEL} />
      <Path d="M34 0l7 -4v-24c0 -15 -8 -27 -20 -32" fill="none" />
      <Block x={-54} y={0} w={108} h={84} dx={22} dy={13} front={RED} side="#A82F22" top="#F08574" />
      <Path d="M-44 10v64M44 10v64" strokeWidth={1.8} />
      <Circle cx={0} cy={34} r={12} fill={INK} />
      <Path d="M-5 38h10l4 24H-9z" fill={INK} />
      <Path d="M-37 14h30M-37 21h14" stroke={PAPER} strokeWidth={3} />
    </Place>
  );
}

export function Key(place: Placed) {
  return (
    <Place {...place}>
      <Path d="M22 -6h62v12h-8v11h-9V6h-7v8h-9V6H22z" fill={YELLOW} />
      <Circle cx={6} cy={0} r={20} fill={YELLOW} />
      <Circle cx={2} cy={0} r={7} fill={INK} />
    </Place>
  );
}

export function AlarmClock(place: Placed) {
  return (
    <Place {...place}>
      <Path d="M-34 46l-12 18M34 46l12 18" strokeWidth={9} />
      <Path d="M-34 46l-12 18M34 46l12 18" strokeWidth={4.5} stroke={STEEL} />
      <Path d="M-7 -60h14v-12H-7zM-11 -72h22" fill={STEEL} />
      <Path d="M-60 -34A26 26 0 0 1 -20 -62z" fill={STEEL} />
      <Path d="M60 -34A26 26 0 0 0 20 -62z" fill={STEEL} />
      <Circle cx={7} cy={-4} r={58} fill="#A82F22" />
      <Circle cx={0} cy={0} r={58} fill={RED} />
      <Circle cx={0} cy={0} r={45} fill={PAPER} />
      <Path
        d="M0 -38v7M0 31v7M-38 0h7M31 0h7M-26.5 -26.5l4.5 4.5M26.5 -26.5l-4.5 4.5M-26.5 26.5l4.5 -4.5M26.5 26.5l-4.5 -4.5"
        strokeWidth={2.8}
      />
      <Path d="M0 0V-24M0 0l17 10" strokeWidth={5} />
      <Circle cx={0} cy={0} r={4.5} fill={INK} />
    </Place>
  );
}

export function Receipt({ stamp = true, ...place }: Placed & { stamp?: boolean }) {
  return (
    <Place {...place}>
      <Path d="M96 0l9 -6v124l-9 7z" fill="#D9CFB5" />
      <Path d="M0 0l9 -6h96l-9 6z" fill={PAPER} />
      <Path d="M0 0h96v125l-12 -9 -12 9 -12 -9 -12 9 -12 -9 -12 9 -12 -9 -12 9z" fill={PAPER} />
      <Path d="M14 18h40M14 32h68M14 44h52" strokeWidth={3.5} />
      <Path d="M14 58h68" strokeDasharray="1 6" />
      {stamp ? (
        <G transform="translate(62 82) rotate(-10)">
          <Circle cx={0} cy={0} r={25} fill={GREEN} />
          <Path d="M-11 1l8 8L12 -8" fill="none" stroke={PAPER} strokeWidth={6} />
        </G>
      ) : null}
    </Place>
  );
}

export function Unplugged(place: Placed) {
  return (
    <Place {...place}>
      <Path d="M-150 40c30 34 60 -20 80 -14" fill="none" strokeWidth={10} />
      <Path d="M-150 40c30 34 60 -20 80 -14" fill="none" strokeWidth={5} stroke={YELLOW} />
      <Path d="M-24 6h24v7H-24zM-24 28h24v7H-24z" fill={STEEL} transform="translate(6 0)" />
      <Path d="M-76 6l14 -14h44v58h-44l-14 -14z" fill={YELLOW} />
      <Path d="M-50 4v34M-40 4v34" strokeWidth={2} />
      <Path d="M150 -18c-30 -30 -44 30 -66 22" fill="none" strokeWidth={10} transform="translate(0 18)" />
      <Path d="M150 -18c-30 -30 -44 30 -66 22" fill="none" strokeWidth={5} stroke={RED} transform="translate(0 18)" />
      <Path d="M90 5l-12 -14H34v58h44l12 -14z" fill={RED} />
      <Path d="M34 -9l-8 5v48l8 5z" fill="#A82F22" />
      <Path d="M30 8v8M30 26v8" strokeWidth={3.5} />
      <Path
        d="M8 -22V-40M-6 -20l-12 -14M22 -20l12 -14M8 62v18M-6 62l-12 14M22 62l12 14"
        strokeWidth={3.5}
        fill="none"
      />
    </Place>
  );
}

export function PhoneAndSim(place: Placed) {
  return (
    <Place {...place}>
      <Path
        d="M0 12a12 12 0 0 1 12 -12h62a12 12 0 0 1 12 12v136a12 12 0 0 1 -12 12H12a12 12 0 0 1 -12 -12z"
        fill={CHARCOAL_DARK}
        transform="translate(9 -6)"
      />
      <Path
        d="M0 12a12 12 0 0 1 12 -12h62a12 12 0 0 1 12 12v136a12 12 0 0 1 -12 12H12a12 12 0 0 1 -12 -12z"
        fill={CHARCOAL}
      />
      <Path d="M8 14a6 6 0 0 1 6 -6h58a6 6 0 0 1 6 6v132a6 6 0 0 1 -6 6H14a6 6 0 0 1 -6 -6z" fill="#BFE3F5" />
      <Path d="M8 100c20 -18 30 8 70 -14v60a6 6 0 0 1 -6 6H14a6 6 0 0 1 -6 -6z" fill={GREEN} />
      <Circle cx={56} cy={42} r={13} fill={YELLOW} />
      <G transform="translate(66 74) rotate(9)">
        <Path d="M0 0h50l20 20v72H0z" fill="#C24A6B" transform="translate(6 -4)" />
        <Path d="M0 0h50l20 20v72H0z" fill="#F29BB6" />
        <Rect x={14} y={34} width={42} height={42} rx={6} fill={YELLOW} />
        <Path d="M14 48h14v14H14M56 48H42v14h14M28 34v42M42 34v42" fill="none" strokeWidth={2} />
      </G>
    </Place>
  );
}

export function BankHouse(place: Placed) {
  return (
    <Place {...place}>
      <Block x={0} y={104} w={150} h={14} dx={24} dy={14} front={STEEL} side={STEEL_DARK} top="#E3E6E9" />
      <Block x={10} y={44} w={130} h={56} dx={20} dy={12} front={CREAM} side="#D9B964" top={CREAM} />
      {[20, 52, 84, 116].map((x) => (
        <Rect key={x} x={x} y={46} width={14} height={54} fill={PAPER} />
      ))}
      <Path d="M150 44l22 -13L96 -18 75 0z" fill="#A82F22" />
      <Path d="M0 44 75 0l75 44z" fill={RED} />
      <Circle cx={75} cy={27} r={9} fill={YELLOW} />
    </Place>
  );
}

export function ReturnArrow(place: Placed) {
  return (
    <Place {...place}>
      <Path d="M78 -20A82 60 0 1 0 60 44" fill="none" strokeWidth={17} strokeLinecap="butt" />
      <Path d="M78 -20A82 60 0 1 0 60 44" fill="none" strokeWidth={12} stroke={PAPER} strokeLinecap="butt" />
      <Path d="M42 26l42 6 -26 34z" fill={PAPER} />
    </Place>
  );
}

export function Leafy({ color = GREEN, ...place }: Placed & { color?: string }) {
  return (
    <Place {...place}>
      <Path d="M0 0c-10 -10 -10 -24 2 -32 10 9 10 23 -2 32zM0 0v-22" fill={color} />
    </Place>
  );
}
