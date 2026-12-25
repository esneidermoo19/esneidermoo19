// Tokens de diseño compartidos por todas las imágenes del README.
export const THEMES = {
  dark: {
    canvas: "#0D1117", surface: "#161B22", elevated: "#21262D", border: "#30363D",
    text: "#E6EDF3", muted: "#8B949E", accent: "#58A6FF", success: "#3FB950",
    levels: ["#21262D", "#0E4429", "#006D32", "#26A641", "#39D353"],
  },
  light: {
    canvas: "#FFFFFF", surface: "#F6F8FA", elevated: "#EAEEF2", border: "#D0D7DE",
    text: "#1F2328", muted: "#656D76", accent: "#0969DA", success: "#1A7F37",
    levels: ["#EBEDF0", "#9BE9A8", "#40C463", "#30A14E", "#216E39"],
  },
};

// Solo fuentes instaladas: GitHub no carga fuentes externas dentro de un SVG.
export const FONTS = {
  heading: "'Mona Sans',Geist,-apple-system,'Segoe UI','Noto Sans',Helvetica,Arial,sans-serif",
  body: "Inter,-apple-system,'Segoe UI','Noto Sans',Helvetica,Arial,sans-serif",
  mono: "'JetBrains Mono',ui-monospace,SFMono-Regular,Consolas,'Liberation Mono',monospace",
};

export const LANGS = ["es", "en"];
