import Image from "next/image";

/** DEARK AI wordmark. `mark` shows only the D symbol (for tight spaces). */
export function Logo({ mark = false, white = false, height = 32 }: { mark?: boolean; white?: boolean; height?: number }) {
  if (mark) {
    return <Image src={white ? "/brand/mark-white.png" : "/brand/mark.png"} alt="DEARK AI" width={height} height={height} priority />;
  }
  return <Image src={white ? "/brand/logo-white.png" : "/brand/logo.png"} alt="DEARK AI" width={Math.round(height * 5.14)} height={height} priority />;
}
