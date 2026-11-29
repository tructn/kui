import { type ComponentType, useId } from "react";

import type { Language } from "../types";

interface LogoProps {
  className?: string;
}

export function DotnetLogo({ className }: LogoProps) {
  return (
    <svg viewBox="0 0 456 456" fill="none" role="presentation" className={className}>
      <path fill="#512BD4" d="M0 0h456v456H0z" />
      <path
        fill="#fff"
        d="M81.274 291.333c-3.224 0-5.965-1.074-8.222-3.223-2.257-2.204-3.386-4.821-3.386-7.851 0-3.086 1.129-5.73 3.386-7.934 2.257-2.204 4.998-3.306 8.222-3.306 3.278 0 6.045 1.102 8.302 3.306 2.311 2.204 3.466 4.848 3.466 7.934 0 3.03-1.155 5.647-3.466 7.851-2.257 2.149-5.024 3.223-8.302 3.223ZM210.167 289.515h-20.958l-55.215-87.109a38.977 38.977 0 0 1-3.466-6.86h-.484c.43 2.535.645 7.962.645 16.281v77.688h-18.54V171h22.328l53.362 85.043c2.257 3.527 3.708 5.951 4.353 7.273h.322c-.537-3.14-.806-8.457-.806-15.951V171h18.459v118.515ZM300.449 289.515h-64.888V171h62.309v16.695h-43.124v33.554h39.739v16.612h-39.739v35.042h45.703v16.612ZM392.667 187.695h-33.21v101.82h-19.185v-101.82h-33.129V171h85.524v16.695Z"
      />
    </svg>
  );
}

const NODE_HEXAGON =
  "M134.923 1.832c-4.344-2.443-9.502-2.443-13.846 0L6.787 67.801C2.443 70.244 0 74.859 0 79.745v132.208c0 4.887 2.715 9.502 6.787 11.945l114.29 65.968c4.344 2.444 9.502 2.444 13.846 0l114.29-65.968c4.344-2.443 6.787-7.058 6.787-11.945V79.745c0-4.886-2.715-9.501-6.787-11.944L134.923 1.832Z";

export function NodeLogo({ className }: LogoProps) {
  // SVG ids are document-global; several logos on one screen would otherwise share the first one's gradients.
  const id = useId();
  const [base, upper, lower, mask] = ["base", "upper", "lower", "mask"].map((part) => `${id}-${part}`);
  return (
    <svg viewBox="0 0 256 292" role="presentation" className={className}>
      <defs>
        <linearGradient id={base} x1="68.188%" x2="27.823%" y1="17.487%" y2="89.755%">
          <stop offset="0%" stopColor="#41873F" />
          <stop offset="32.88%" stopColor="#418B3D" />
          <stop offset="63.52%" stopColor="#419637" />
          <stop offset="93.19%" stopColor="#3FA92D" />
          <stop offset="100%" stopColor="#3FAE2A" />
        </linearGradient>
        <linearGradient id={upper} x1="43.277%" x2="159.245%" y1="55.169%" y2="-18.306%">
          <stop offset="13.76%" stopColor="#41873F" />
          <stop offset="40.32%" stopColor="#54A044" />
          <stop offset="71.36%" stopColor="#66B848" />
          <stop offset="90.81%" stopColor="#6CC04A" />
        </linearGradient>
        <linearGradient id={lower} x1="-4.389%" x2="101.499%" y1="49.997%" y2="49.997%">
          <stop offset="9.192%" stopColor="#6CC04A" />
          <stop offset="28.64%" stopColor="#66B848" />
          <stop offset="59.68%" stopColor="#54A044" />
          <stop offset="86.24%" stopColor="#41873F" />
        </linearGradient>
        <mask id={mask} fill="#fff">
          <path d={NODE_HEXAGON} />
        </mask>
      </defs>
      <path fill={`url(#${base})`} d={NODE_HEXAGON} />
      <path
        fill={`url(#${upper})`}
        mask={`url(#${mask})`}
        d="M249.485 67.8 134.65 1.833c-1.086-.542-2.443-1.085-3.529-1.357L2.443 220.912c1.086 1.357 2.444 2.443 3.8 3.258l114.834 65.968c3.258 1.9 7.059 2.443 10.588 1.357L252.47 70.515c-.815-1.086-1.9-1.9-2.986-2.714Z"
      />
      <path
        fill={`url(#${lower})`}
        mask={`url(#${mask})`}
        d="M249.756 223.898c3.258-1.9 5.701-5.158 6.787-8.687L130.579.204c-3.258-.543-6.787-.272-9.773 1.628L6.786 67.53l122.979 224.238c1.628-.272 3.529-.815 5.158-1.63l114.833-66.239Z"
      />
    </svg>
  );
}

export function PythonLogo({ className }: LogoProps) {
  const id = useId();
  const [blue, yellow] = [`${id}-blue`, `${id}-yellow`];
  return (
    <svg viewBox="16 16 32 32" fill="none" role="presentation" className={className}>
      <defs>
        <linearGradient id={blue} x1="19.075" x2="34.898" y1="18.782" y2="34.658" gradientUnits="userSpaceOnUse">
          <stop stopColor="#387EB8" />
          <stop offset="1" stopColor="#366994" />
        </linearGradient>
        <linearGradient id={yellow} x1="28.809" x2="45.803" y1="28.882" y2="45.163" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFE052" />
          <stop offset="1" stopColor="#FFC331" />
        </linearGradient>
      </defs>
      <path
        fill={`url(#${blue})`}
        d="M31.885 16c-8.124 0-7.617 3.523-7.617 3.523l.01 3.65h7.752v1.095H21.197S16 23.678 16 31.876c0 8.196 4.537 7.906 4.537 7.906h2.708v-3.804s-.146-4.537 4.465-4.537h7.688s4.32.07 4.32-4.175v-7.019S40.374 16 31.885 16zm-4.275 2.454a1.394 1.394 0 1 1 0 2.79 1.393 1.393 0 0 1-1.395-1.395c0-.771.624-1.395 1.395-1.395z"
      />
      <path
        fill={`url(#${yellow})`}
        d="M32.115 47.833c8.124 0 7.617-3.523 7.617-3.523l-.01-3.65H31.97v-1.095h10.832S48 40.155 48 31.958c0-8.197-4.537-7.906-4.537-7.906h-2.708v3.803s.146 4.537-4.465 4.537h-7.688s-4.32-.07-4.32 4.175v7.019s-.656 4.247 7.833 4.247zm4.275-2.454a1.393 1.393 0 0 1-1.395-1.395 1.394 1.394 0 1 1 1.395 1.395z"
      />
    </svg>
  );
}

/** The supplied mark is white; it sits on Go's brand cyan so it reads on light and dark backgrounds alike. */
export function GoLogo({ className }: LogoProps) {
  return (
    <svg viewBox="-12 -76.5 231 231" role="presentation" className={className}>
      <rect x="-12" y="-76.5" width="231" height="231" fill="#00ADD8" />
      <g fill="#fff" fillRule="evenodd">
        <path d="m16.2 24.1c-.4 0-.5-.2-.3-.5l2.1-2.7c.2-.3.7-.5 1.1-.5h35.7c.4 0 .5.3.3.6l-1.7 2.6c-.2.3-.7.6-1 .6z" />
        <path d="m1.1 33.3c-.4 0-.5-.2-.3-.5l2.1-2.7c.2-.3.7-.5 1.1-.5h45.6c.4 0 .6.3.5.6l-.8 2.4c-.1.4-.5.6-.9.6z" />
        <path d="m25.3 42.5c-.4 0-.5-.3-.3-.6l1.4-2.5c.2-.3.6-.6 1-.6h20c.4 0 .6.3.6.7l-.2 2.4c0 .4-.4.7-.7.7z" />
        <g transform="translate(55)">
          <path d="m74.1 22.3c-6.3 1.6-10.6 2.8-16.8 4.4-1.5.4-1.6.5-2.9-1-1.5-1.7-2.6-2.8-4.7-3.8-6.3-3.1-12.4-2.2-18.1 1.5-6.8 4.4-10.3 10.9-10.2 19 .1 8 5.6 14.6 13.5 15.7 6.8.9 12.5-1.5 17-6.6.9-1.1 1.7-2.3 2.7-3.7-3.6 0-8.1 0-19.3 0-2.1 0-2.6-1.3-1.9-3 1.3-3.1 3.7-8.3 5.1-10.9.3-.6 1-1.6 2.5-1.6h36.4c-.2 2.7-.2 5.4-.6 8.1-1.1 7.2-3.8 13.8-8.2 19.6-7.2 9.5-16.6 15.4-28.5 17-9.8 1.3-18.9-.6-26.9-6.6-7.4-5.6-11.6-13-12.7-22.2-1.3-10.9 1.9-20.7 8.5-29.3 7.1-9.3 16.5-15.2 28-17.3 9.4-1.7 18.4-.6 26.5 4.9 5.3 3.5 9.1 8.3 11.6 14.1.6.9.2 1.4-1 1.7z" />
          <path
            fillRule="nonzero"
            d="m107.2 77.6c-9.1-.2-17.4-2.8-24.4-8.8-5.9-5.1-9.6-11.6-10.8-19.3-1.8-11.3 1.3-21.3 8.1-30.2 7.3-9.6 16.1-14.6 28-16.7 10.2-1.8 19.8-.8 28.5 5.1 7.9 5.4 12.8 12.7 14.1 22.3 1.7 13.5-2.2 24.5-11.5 33.9-6.6 6.7-14.7 10.9-24 12.8-2.7.5-5.4.6-8 .9zm23.8-40.4c-.1-1.3-.1-2.3-.3-3.3-1.8-9.9-10.9-15.5-20.4-13.3-9.3 2.1-15.3 8-17.5 17.4-1.8 7.8 2 15.7 9.2 18.9 5.5 2.4 11 2.1 16.3-.6 7.9-4.1 12.2-10.5 12.7-19.1z"
          />
        </g>
      </g>
    </svg>
  );
}

/** `null` where no mark has been supplied yet; callers then show the language's name alone. */
export const LANGUAGE_LOGOS: Record<Language, ComponentType<LogoProps> | null> = {
  dotnet: DotnetLogo,
  node: NodeLogo,
  python: PythonLogo,
  go: GoLogo,
  rust: null,
};
