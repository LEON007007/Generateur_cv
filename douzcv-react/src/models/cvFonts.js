/**
 * Polices des CV et des lettres : pile CSS pour l'aperçu, et fichiers TTF pour écrire le PDF en vrai texte.
 * Les TTF viennent de Google Fonts, comme les polices de l'aperçu, et ne sont chargés qu'à l'export.
 * Clé d'un fichier : graisse, suivie de « i » pour l'italique.
 */
const GSTATIC = 'https://fonts.gstatic.com/s/'

export const CV_FONTS = {
  'Poppins': {
    css: "'Poppins', 'Segoe UI', sans-serif",
    serif: false,
    ttf: {
      '400': 'poppins/v24/pxiEyp8kv8JHgFVrFJA.ttf',
      '600': 'poppins/v24/pxiByp8kv8JHgFVrLEj6V1s.ttf',
      '700': 'poppins/v24/pxiByp8kv8JHgFVrLCz7V1s.ttf',
      '400i': 'poppins/v24/pxiGyp8kv8JHgFVrJJLedw.ttf',
      '700i': 'poppins/v24/pxiDyp8kv8JHgFVrJJLmy15lEA.ttf'
    }
  },
  'Source Sans 3': {
    css: "'Source Sans 3', 'Segoe UI', sans-serif",
    serif: false,
    ttf: {
      '400': 'sourcesans3/v20/nwpBtKy2OAdR1K-IwhWudF-R9QMylBJAV3Bo8Ky461EN.ttf',
      '700': 'sourcesans3/v20/nwpBtKy2OAdR1K-IwhWudF-R9QMylBJAV3Bo8Kxf7FEN.ttf',
      '400i': 'sourcesans3/v20/nwpDtKy2OAdR1K-IwhWudF-R3woAa8opPOrG97lwqLlO9C4.ttf',
      '700i': 'sourcesans3/v20/nwpDtKy2OAdR1K-IwhWudF-R3woAa8opPOrG97lwqF5J9C4.ttf'
    }
  },
  'Lato': {
    css: "'Lato', 'Segoe UI', sans-serif",
    serif: false,
    ttf: {
      '400': 'lato/v25/S6uyw4BMUTPHvxk.ttf',
      '700': 'lato/v25/S6u9w4BMUTPHh6UVew8.ttf',
      '900': 'lato/v25/S6u9w4BMUTPHh50Xew8.ttf',
      '400i': 'lato/v25/S6u8w4BMUTPHjxswWw.ttf',
      '700i': 'lato/v25/S6u_w4BMUTPHjxsI5wqPHA.ttf'
    }
  },
  'Plus Jakarta Sans': {
    css: "'Plus Jakarta Sans', 'Segoe UI', sans-serif",
    serif: false,
    ttf: {
      '400': 'plusjakartasans/v12/LDIbaomQNQcsA88c7O9yZ4KMCoOg4IA6-91aHEjcWuA_qU7NSg.ttf',
      '700': 'plusjakartasans/v12/LDIbaomQNQcsA88c7O9yZ4KMCoOg4IA6-91aHEjcWuA_TknNSg.ttf',
      '800': 'plusjakartasans/v12/LDIbaomQNQcsA88c7O9yZ4KMCoOg4IA6-91aHEjcWuA_KUnNSg.ttf',
      '400i': 'plusjakartasans/v12/LDIZaomQNQcsA88c7O9yZ4KMCoOg4KozySKCdSNG9OcqYQ0lCR_Q.ttf',
      '700i': 'plusjakartasans/v12/LDIZaomQNQcsA88c7O9yZ4KMCoOg4KozySKCdSNG9OcqYQ3CDh_Q.ttf'
    }
  },
  'DM Sans': {
    css: "'DM Sans', 'Segoe UI', sans-serif",
    serif: false,
    ttf: {
      '400': 'dmsans/v17/rP2tp2ywxg089UriI5-g4vlH9VoD8CmcqZG40F9JadbnoEwAopxhTg.ttf',
      '700': 'dmsans/v17/rP2tp2ywxg089UriI5-g4vlH9VoD8CmcqZG40F9JadbnoEwARZthTg.ttf',
      '800': 'dmsans/v17/rP2tp2ywxg089UriI5-g4vlH9VoD8CmcqZG40F9JadbnoEwAIpthTg.ttf',
      '400i': 'dmsans/v17/rP2rp2ywxg089UriCZaSExd86J3t9jz86Mvy4qCRAL19DksVat-JDW3z.ttf',
      '700i': 'dmsans/v17/rP2rp2ywxg089UriCZaSExd86J3t9jz86Mvy4qCRAL19DksVat9uCm3z.ttf'
    }
  },
  'Inter': {
    css: "'Inter', 'Segoe UI', sans-serif",
    serif: false,
    ttf: {
      '400': 'inter/v21/UcCO3FwrK3iLTeHuS_nVMrMxCp50SjIw2boKoduKmMEVuLyfMZg.ttf',
      '700': 'inter/v21/UcCO3FwrK3iLTeHuS_nVMrMxCp50SjIw2boKoduKmMEVuFuYMZg.ttf',
      '400i': 'inter/v21/UcCM3FwrK3iLTcvneQg7Ca725JhhKnNqk4j1ebLhAm8SrXTc2dthjQ.ttf',
      '700i': 'inter/v21/UcCM3FwrK3iLTcvneQg7Ca725JhhKnNqk4j1ebLhAm8SrXTcPtxhjQ.ttf'
    }
  },
  'Lora': {
    css: "'Lora', Georgia, serif",
    serif: true,
    ttf: {
      '400': 'lora/v37/0QI6MX1D_JOuGQbT0gvTJPa787weuyJG.ttf',
      '700': 'lora/v37/0QI6MX1D_JOuGQbT0gvTJPa787z5vCJG.ttf',
      '400i': 'lora/v37/0QI8MX1D_JOuMw_hLdO6T2wV9KnW-MoFkqg.ttf',
      '700i': 'lora/v37/0QI8MX1D_JOuMw_hLdO6T2wV9KnW-C0Ckqg.ttf'
    }
  },
  'Merriweather': {
    css: "'Merriweather', Georgia, serif",
    serif: true,
    ttf: {
      '400': 'merriweather/v33/u-4D0qyriQwlOrhSvowK_l5UcA6zuSYEqOzpPe3HOZJ5eX1WtLaQwmYiScCmDxhtNOKl8yDr3icqEw.ttf',
      '700': 'merriweather/v33/u-4D0qyriQwlOrhSvowK_l5UcA6zuSYEqOzpPe3HOZJ5eX1WtLaQwmYiScCmDxhtNOKl8yDrOSAqEw.ttf',
      '400i': 'merriweather/v33/u-4B0qyriQwlOrhSvowK_l5-eTxCVx0ZbwLvKH2Gk9hLmp0v5yA-xXPqCzLvPee1XYk_XSf-FmTCUF3w.ttf',
      '700i': 'merriweather/v33/u-4B0qyriQwlOrhSvowK_l5-eTxCVx0ZbwLvKH2Gk9hLmp0v5yA-xXPqCzLvPee1XYk_XSf-FmQlV13w.ttf'
    }
  },
  'Playfair Display': {
    css: "'Playfair Display', Georgia, serif",
    serif: true,
    ttf: {
      '400': 'playfairdisplay/v40/nuFvD-vYSZviVYUb_rj3ij__anPXJzDwcbmjWBN2PKdFvUDQ.ttf',
      '700': 'playfairdisplay/v40/nuFvD-vYSZviVYUb_rj3ij__anPXJzDwcbmjWBN2PKeiukDQ.ttf',
      '400i': 'playfairdisplay/v40/nuFRD-vYSZviVYUb_rj3ij__anPXDTnCjmHKM4nYO7KN_qiTbtY.ttf',
      '700i': 'playfairdisplay/v40/nuFRD-vYSZviVYUb_rj3ij__anPXDTnCjmHKM4nYO7KN_k-UbtY.ttf'
    }
  }
}

/** Fichier TTF le plus proche de la graisse demandée (l'italique passe avant la graisse). */
export function ttfFor(family, weight = 400, italic = false) {
  const files = CV_FONTS[family]?.ttf
  if (!files) return null
  const key = Object.keys(files)
    .filter((name) => name.endsWith('i') === italic)
    .sort((a, b) => Math.abs(parseInt(a, 10) - weight) - Math.abs(parseInt(b, 10) - weight))[0]
  return { key: `${family} ${key}`, url: GSTATIC + files[key] }
}
