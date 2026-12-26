import { memo } from 'react';
import Svg, { G, Path } from 'react-native-svg';
import {
  AlarmClock,
  BankHouse,
  BigCoin,
  ChaiGlass,
  Coin,
  INK,
  Key,
  Leafy,
  Padlock,
  PhoneAndSim,
  Receipt,
  ReturnArrow,
  Rickshaw,
  Soundbox,
  Standee,
  Unplugged,
} from './objects';

export type PictureName =
  | 'counter'
  | 'rickshaw'
  | 'standee'
  | 'padlock'
  | 'device'
  | 'bank'
  | 'paid'
  | 'waiting'
  | 'unplugged'
  | 'returned'
  | 'empty';

const PICTURES: Record<PictureName, () => React.JSX.Element> = {
  counter: () => (
    <>
      <Soundbox x={44} y={72} scale={1.12} />
      <Standee x={208} y={42} scale={1.16} />
      <ChaiGlass x={172} y={178} scale={1.04} />
      <Coin x={104} y={214} />
      <Coin x={326} y={214} face="#F0F1F2" edge="#A9AFB6" scale={0.86} />
    </>
  ),
  rickshaw: () => (
    <>
      <BigCoin x={106} y={46} scale={0.66} rotate={-8} />
      <Rickshaw x={76} y={64} scale={1.12} />
      <Path d="M14 132h38M2 160h44M24 188h30" stroke={INK} strokeWidth={4} strokeLinecap="round" />
      <Path d="M6 222h348" stroke={INK} strokeWidth={2.4} strokeLinecap="round" />
      <Leafy x={322} y={221} scale={1.3} />
      <Leafy x={336} y={221} scale={0.9} color="#8CBF3F" />
    </>
  ),
  standee: () => (
    <>
      <Standee x={128} y={34} scale={1.2} />
      <ChaiGlass x={78} y={176} scale={1.04} />
      <Coin x={288} y={210} />
      <Coin x={288} y={199} />
    </>
  ),
  padlock: () => (
    <>
      <Padlock x={176} y={104} scale={1.22} />
      <Key x={44} y={204} rotate={-14} />
      <Coin x={316} y={210} scale={0.9} />
    </>
  ),
  device: () => <PhoneAndSim x={112} y={34} scale={1.12} />,
  bank: () => (
    <>
      <BankHouse x={78} y={64} scale={1.2} />
      <Coin x={52} y={208} />
      <Coin x={316} y={212} scale={0.86} face="#F0F1F2" edge="#A9AFB6" />
    </>
  ),
  paid: () => (
    <>
      <Receipt x={126} y={40} scale={1.28} />
      <ChaiGlass x={92} y={172} scale={1.06} />
      <Coin x={300} y={206} />
      <Coin x={300} y={195} />
    </>
  ),
  waiting: () => (
    <>
      <AlarmClock x={180} y={124} scale={1.2} />
      <Coin x={66} y={208} scale={0.95} />
      <Coin x={300} y={212} scale={0.8} face="#F0F1F2" edge="#A9AFB6" />
    </>
  ),
  unplugged: () => <Unplugged x={176} y={100} scale={1.12} />,
  returned: () => (
    <G>
      <ReturnArrow x={176} y={122} scale={1.32} />
      <BigCoin x={180} y={122} scale={0.98} />
    </G>
  ),
  empty: () => (
    <>
      <ChaiGlass x={180} y={134} scale={1.6} empty />
      <Coin x={256} y={200} />
    </>
  ),
};

/** Decorative: whatever a picture says, the words beside it say too. */
export const Picture = memo(function Picture({ name, width = 340 }: { name: PictureName; width?: number }) {
  return (
    <Svg
      width={width}
      height={(width * 240) / 360}
      viewBox="0 0 360 240"
      accessible={false}
      aria-hidden
      importantForAccessibility="no-hide-descendants"
    >
      {PICTURES[name]()}
    </Svg>
  );
});
