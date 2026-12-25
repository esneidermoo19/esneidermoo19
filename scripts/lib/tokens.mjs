// Tokens de diseño compartidos por todas las imágenes del README.
export const THEMES = {
  dark: {
    canvas: "#0D1117", surface: "#161B22", elevated: "#21262D", border: "#30363D",
    text: "#E6EDF3", muted: "#8B949E", accent: "#58A6FF", success: "#3FB950",
    purple: "#A371F7", amber: "#D29922",
    // Del mes sin actividad al más activo: fondo del cuadro, texto y barra.
    levels: [
      ["#0D1117", "#8B949E", "#79C0FF"], ["#1B2B40", "#E6EDF3", "#79C0FF"], ["#264A75", "#E6EDF3", "#79C0FF"],
      ["#2560A0", "#FFFFFF", "#A5D6FF"], ["#1F6FEB", "#FFFFFF", "#CAE8FF"],
    ],
  },
  light: {
    canvas: "#FFFFFF", surface: "#F6F8FA", elevated: "#EAEEF2", border: "#D0D7DE",
    text: "#1F2328", muted: "#656D76", accent: "#0969DA", success: "#1A7F37",
    purple: "#8250DF", amber: "#9A6700",
    levels: [
      ["#FFFFFF", "#656D76", "#0969DA"], ["#DDF4FF", "#1F2328", "#0969DA"], ["#B6E3FF", "#1F2328", "#0969DA"],
      ["#80CCFF", "#1F2328", "#0550AE"], ["#0969DA", "#FFFFFF", "#DDF4FF"],
    ],
  },
};

// Solo fuentes instaladas: GitHub no carga fuentes externas dentro de un SVG.
export const FONTS = {
  heading: "'Mona Sans',Geist,-apple-system,'Segoe UI','Noto Sans',Helvetica,Arial,sans-serif",
  body: "Inter,-apple-system,'Segoe UI','Noto Sans',Helvetica,Arial,sans-serif",
  mono: "'JetBrains Mono',ui-monospace,SFMono-Regular,Consolas,'Liberation Mono',monospace",
};

export const LANGS = ["es", "en"];
