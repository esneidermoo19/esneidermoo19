// Tokens de diseño compartidos por todas las imágenes del README.
export const THEMES = {
  dark: {
    canvas: "#0D1117", surface: "#161B22", elevated: "#21262D", border: "#30363D",
    text: "#E6EDF3", muted: "#8B949E", accent: "#58A6FF", success: "#3FB950",
    purple: "#A371F7", amber: "#D29922",
    // Del mes sin actividad al de más actividad: fondo del cuadro y color de su texto.
    levels: [["#21262D", "#8B949E"], ["#2C4057", "#E6EDF3"], ["#385C85", "#E6EDF3"], ["#4880C0", "#0D1117"], ["#58A6FF", "#0D1117"]],
  },
  light: {
    canvas: "#FFFFFF", surface: "#F6F8FA", elevated: "#EAEEF2", border: "#D0D7DE",
    text: "#1F2328", muted: "#656D76", accent: "#0969DA", success: "#1A7F37",
    purple: "#8250DF", amber: "#9A6700",
    levels: [["#EAEEF2", "#656D76"], ["#BDD3ED", "#1F2328"], ["#8CB6E8", "#1F2328"], ["#5898E2", "#1F2328"], ["#0969DA", "#FFFFFF"]],
  },
};

// Solo fuentes instaladas: GitHub no carga fuentes externas dentro de un SVG.
export const FONTS = {
  heading: "'Mona Sans',Geist,-apple-system,'Segoe UI','Noto Sans',Helvetica,Arial,sans-serif",
  body: "Inter,-apple-system,'Segoe UI','Noto Sans',Helvetica,Arial,sans-serif",
  mono: "'JetBrains Mono',ui-monospace,SFMono-Regular,Consolas,'Liberation Mono',monospace",
};

export const LANGS = ["es", "en"];
