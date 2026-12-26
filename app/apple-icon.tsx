import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 14,
          background: "#f1f4f2",
        }}
      >
        <div style={{ width: 46, height: 92, borderRadius: 10, border: "5px solid #2b3433" }} />
        <div style={{ width: 46, height: 92, borderRadius: 10, background: "#4c7568" }} />
      </div>
    ),
    size,
  );
}
