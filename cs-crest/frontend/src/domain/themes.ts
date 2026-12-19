export type PortfolioThemeId =
  | 'executive-obsidian'
  | 'editorial-ivory'
  | 'retro-arcade'
  | 'indie-zine'
  | 'midnight-gold'
  | 'retro-mac';

export type ThemeStyleGroup =
  | 'Executive'
  | 'Editorial'
  | 'Retro & Classic'
  | 'Indie & Art';

export type PortfolioLayoutVariant =
  | 'bento-collage'
  | 'editorial-spread'
  | 'zine-scrapbook'
  | 'cinema-spotlight'
  | 'retro-desktop'
  | 'swiss-folio';

export interface PortfolioThemeSpec {
  id: PortfolioThemeId;
  name: string;
  tagline: string;
  styleGroup: ThemeStyleGroup;
  styleBadge: string;
  layoutVariant: PortfolioLayoutVariant;
  layoutLabel: string;
  isDark: boolean;
  preview: {
    canvas: string;
    surface: string;
    accent: string;
    ink: string;
    radiusClass: string;
  };
  shell: {
    headerBg: string;
    headerBorder: string;
    accentHex: string;
    canvasBg: string;
  };
  classes: {
    wrapper: string;
    heroCard: string;
    heroPortraitFrame: string;
    portraitCaption: string;
    statTile: string;
    card: string;
    featuredCard: string;
    callout: string;
    displayFont: string;
    bodyFont: string;
    monoFont: string;
    heading: string;
    bodyText: string;
    mutedText: string;
    accentText: string;
    verifiedText: string;
    verifiedBadge: string;
    divider: string;
    controlShell: string;
    activeTab: string;
    inactiveTab: string;
    primaryBtn: string;
    secondaryBtn: string;
    timelineSpine: string;
    timelineNode: string;
    modalSurface: string;
    modalHeader: string;
    cornerHint: 'curved' | 'retro' | 'editorial' | 'zine';
  };
}

export const CURATED_PORTRAITS: Array<{ id: string; label: string; url: string }> = [
  {
    id: 'scholar-editorial-a',
    label: 'Studio Portrait I',
    url: '/src/assets/images/portrait_scholar_aanya_1796489797880.jpg',
  },
  {
    id: 'scholar-editorial-b',
    label: 'Studio Portrait II',
    url: '/src/assets/images/portrait_scholar_rohan_1796489800126.jpg',
  },
];

export const ACHIEVEMENT_VISUALS = {
  science: '/src/assets/images/ach_science_math_1796532174019.jpg',
  robotics: '/src/assets/images/ach_robotics_tech_1796532174708.jpg',
  arts: '/src/assets/images/ach_arts_culture_1796532175720.jpg',
  athletics: '/src/assets/images/ach_athletics_sports_1796532175946.jpg',
  leadership: '/src/assets/images/ach_leadership_civic_1796532176427.jpg',
} as const;

const ALL_ACHIEVEMENT_IMAGES = [
  ACHIEVEMENT_VISUALS.science,
  ACHIEVEMENT_VISUALS.robotics,
  ACHIEVEMENT_VISUALS.leadership,
  ACHIEVEMENT_VISUALS.arts,
  ACHIEVEMENT_VISUALS.athletics,
];

/**
 * Picks a tailored editorial photograph for an achievement collage tile.
 * Uses smart keyword matching while diversifying repeated categories so a collage
 * never looks repetitive.
 */
export function getAchievementVisual(
  categoryName: string,
  title: string,
  index: number
): string {
  const text = `${categoryName} ${title}`.toLowerCase();

  if (text.includes('robot') || text.includes('ai') || text.includes('system') || text.includes('tech') || text.includes('engineer') || text.includes('hack')) {
    return ACHIEVEMENT_VISUALS.robotics;
  }
  if (text.includes('symposium') || text.includes('lecture') || text.includes('debate') || text.includes('model un') || text.includes('lead') || text.includes('civic') || text.includes('conference')) {
    return ACHIEVEMENT_VISUALS.leadership;
  }
  if (text.includes('sport') || text.includes('athlet') || text.includes('track') || text.includes('swim') || text.includes('sprint') || text.includes('marathon')) {
    return ACHIEVEMENT_VISUALS.athletics;
  }
  if (text.includes('art') || text.includes('music') || text.includes('design') || text.includes('cultur') || text.includes('film') || text.includes('literat') || text.includes('violin')) {
    return ACHIEVEMENT_VISUALS.arts;
  }
  if (text.includes('science') || text.includes('math') || text.includes('olympiad') || text.includes('informatics') || text.includes('algorithm')) {
    return ACHIEVEMENT_VISUALS.science;
  }

  return ALL_ACHIEVEMENT_IMAGES[index % ALL_ACHIEVEMENT_IMAGES.length];
}

/**
 * Assigns distinct editorial photographs across a collage list so adjacent tiles
 * never repeat the same image while respecting category affinity first.
 */
export function buildCollageVisualMap(
  items: Array<{ id: string; categoryName: string; title: string }>
): Record<string, string> {
  const result: Record<string, string> = {};
  const used = new Set<string>();

  items.forEach((item, idx) => {
    const preferred = getAchievementVisual(item.categoryName, item.title, idx);
    if (!used.has(preferred)) {
      result[item.id] = preferred;
      used.add(preferred);
    } else {
      const unused = ALL_ACHIEVEMENT_IMAGES.find((img) => !used.has(img));
      const chosen = unused ?? ALL_ACHIEVEMENT_IMAGES[idx % ALL_ACHIEVEMENT_IMAGES.length];
      result[item.id] = chosen;
      used.add(chosen);
      if (used.size >= ALL_ACHIEVEMENT_IMAGES.length) {
        used.clear();
      }
    }
  });

  return result;
}

export const PORTFOLIO_THEMES: PortfolioThemeSpec[] = [
  {
    id: 'executive-obsidian',
    name: 'Executive Obsidian',
    tagline: 'Dark bento collage & portrait split',
    styleGroup: 'Executive',
    styleBadge: 'Signature',
    layoutVariant: 'bento-collage',
    layoutLabel: 'Bento',
    isDark: false,
    preview: {
      canvas: '#F4F6FA',
      surface: '#141722',
      accent: '#3B52F5',
      ink: '#FFFFFF',
      radiusClass: 'rounded-2xl',
    },
    shell: {
      headerBg: 'bg-[#121520]/95',
      headerBorder: 'border-[#272C3D]',
      accentHex: '#4F67FF',
      canvasBg: '#F4F6FA',
    },
    classes: {
      wrapper: 'bg-transparent',
      heroCard:
        'rounded-[32px] bg-[#131622] text-white border border-white/10 shadow-[0_28px_70px_-24px_rgba(15,19,35,0.48)]',
      heroPortraitFrame:
        'rounded-[26px] border border-white/15 bg-[#1B2032] shadow-[0_24px_54px_-18px_rgba(0,0,0,0.65)]',
      portraitCaption: 'bg-[#131622]/85 text-slate-200 border border-white/12',
      statTile: 'rounded-2xl bg-white/[0.06] border border-white/10',
      card: 'rounded-[24px] bg-white border border-[#E2E6F0] shadow-[0_12px_36px_-18px_rgba(15,23,42,0.12)] hover:border-[#B9C5E6] hover:shadow-[0_24px_50px_-20px_rgba(46,63,209,0.2)]',
      featuredCard:
        'rounded-[28px] bg-white border border-[#D8E0F2] shadow-[0_20px_54px_-24px_rgba(24,33,77,0.16)] hover:border-[#8F9FF5]',
      callout: 'rounded-2xl bg-[#F6F8FD] border border-[#E4E9F5]',
      displayFont: 'font-display',
      bodyFont: 'font-sans',
      monoFont: 'font-mono',
      heading: 'text-[#121520]',
      bodyText: 'text-[#3F4656]',
      mutedText: 'text-slate-500',
      accentText: 'text-[#2E3FD1]',
      verifiedText: 'text-[#0F6E43]',
      verifiedBadge: 'text-[#0F6E43]',
      divider: 'border-[#E8ECF4]',
      controlShell: 'rounded-2xl bg-[#E7ECF5]/85 p-1.5',
      activeTab: 'rounded-xl bg-white text-[#121520] shadow-sm',
      inactiveTab: 'text-slate-600 hover:text-[#121520]',
      primaryBtn:
        'rounded-xl bg-[#2E3FD1] hover:bg-[#2230AE] text-white shadow-[0_8px_20px_-6px_rgba(46,63,209,0.5)]',
      secondaryBtn:
        'rounded-xl border border-white/18 bg-white/[0.08] hover:bg-white/[0.15] text-white',
      timelineSpine: 'bg-gradient-to-b from-[#2E3FD1] via-[#A9B5EC] to-transparent',
      timelineNode: 'rounded-full bg-[#2E3FD1] ring-4 ring-[#EEF1FF]',
      modalSurface: 'rounded-[28px] bg-white border border-[#D9DDE5]',
      modalHeader: 'bg-[#131622] text-white',
      cornerHint: 'curved',
    },
  },
  {
    id: 'editorial-ivory',
    name: 'Vogue Editorial',
    tagline: 'Left-portrait magazine lookbook',
    styleGroup: 'Editorial',
    styleBadge: 'Magazine',
    layoutVariant: 'editorial-spread',
    layoutLabel: 'Lookbook',
    isDark: false,
    preview: {
      canvas: '#FAF7F2',
      surface: '#FFFFFF',
      accent: '#9F1239',
      ink: '#171412',
      radiusClass: 'rounded-3xl',
    },
    shell: {
      headerBg: 'bg-[#1C1816]/95',
      headerBorder: 'border-[#332B27]',
      accentHex: '#E11D48',
      canvasBg: '#FAF7F2',
    },
    classes: {
      wrapper: 'bg-transparent',
      heroCard:
        'rounded-[34px] bg-[#FFFDF9] text-[#171412] border border-[#E7DFD3] shadow-[0_24px_64px_-28px_rgba(48,32,20,0.16)]',
      heroPortraitFrame:
        'rounded-[28px] border border-[#E5DACB] bg-[#F3ECE1] shadow-[0_20px_48px_-18px_rgba(45,30,18,0.22)]',
      portraitCaption: 'bg-[#FFFDF9]/92 text-[#2C2520] border border-[#E5DACB]',
      statTile: 'rounded-2xl bg-[#F7F2EA] border border-[#E8DFD3]',
      card: 'rounded-[26px] bg-[#FFFDF9] border border-[#EAE1D5] shadow-[0_10px_30px_-18px_rgba(45,30,18,0.12)] hover:border-[#C5A48A]',
      featuredCard:
        'rounded-[30px] bg-[#FFFDF9] border border-[#DFD2C2] shadow-[0_18px_46px_-22px_rgba(45,30,18,0.16)] hover:border-[#9F1239]/50',
      callout: 'rounded-2xl bg-[#F8F3EB] border border-[#EAE0D2]',
      displayFont: 'font-playfair',
      bodyFont: 'font-sans',
      monoFont: 'font-mono',
      heading: 'text-[#171412]',
      bodyText: 'text-[#443C36]',
      mutedText: 'text-[#7A6F66]',
      accentText: 'text-[#9F1239]',
      verifiedText: 'text-[#166534]',
      verifiedBadge: 'text-[#166534]',
      divider: 'border-[#EAE1D5]',
      controlShell: 'rounded-2xl bg-[#EFE8DC] p-1.5',
      activeTab: 'rounded-xl bg-[#FFFDF9] text-[#171412] shadow-sm',
      inactiveTab: 'text-[#6A5F55] hover:text-[#171412]',
      primaryBtn:
        'rounded-xl bg-[#171412] hover:bg-[#9F1239] text-[#FFFDF9] shadow-[0_8px_20px_-8px_rgba(23,20,18,0.4)]',
      secondaryBtn:
        'rounded-xl border border-[#D8CCBC] bg-[#F7F2EA] hover:border-[#171412] text-[#171412]',
      timelineSpine: 'bg-gradient-to-b from-[#9F1239] via-[#DEC4B0] to-transparent',
      timelineNode: 'rounded-full bg-[#9F1239] ring-4 ring-[#FCE7F3]',
      modalSurface: 'rounded-[28px] bg-[#FFFDF9] border border-[#E5DACB]',
      modalHeader: 'bg-[#171412] text-[#FFFDF9]',
      cornerHint: 'editorial',
    },
  },
  {
    id: 'retro-arcade',
    name: 'Retro 80s CRT',
    tagline: 'Multi-window synthwave deck',
    styleGroup: 'Retro & Classic',
    styleBadge: 'Retro',
    layoutVariant: 'retro-desktop',
    layoutLabel: 'Windows',
    isDark: true,
    preview: {
      canvas: '#0C0A18',
      surface: '#151229',
      accent: '#22D3EE',
      ink: '#F8FAFC',
      radiusClass: 'rounded-lg',
    },
    shell: {
      headerBg: 'bg-[#090714]/95',
      headerBorder: 'border-[#22D3EE]/30',
      accentHex: '#22D3EE',
      canvasBg: '#0C0A18',
    },
    classes: {
      wrapper: 'theme-bg-retro-crt rounded-[28px] p-4 sm:p-6 border border-[#22D3EE]/25',
      heroCard:
        'rounded-2xl bg-[#141028]/95 text-[#F4F7FF] border-2 border-[#22D3EE]/45 shadow-[0_0_40px_-10px_rgba(34,211,238,0.32)]',
      heroPortraitFrame:
        'rounded-xl border-2 border-[#F43F5E]/70 bg-[#0B0818] shadow-[0_0_32px_-8px_rgba(244,63,94,0.45)]',
      portraitCaption: 'bg-[#0C0A18]/90 text-[#22D3EE] border border-[#22D3EE]/40',
      statTile: 'rounded-xl bg-[#1C1638] border border-[#22D3EE]/30',
      card: 'rounded-xl bg-[#141028]/95 border border-[#38BDF8]/30 shadow-[0_12px_30px_-14px_rgba(34,211,238,0.18)] hover:border-[#22D3EE] hover:shadow-[0_0_28px_-8px_rgba(34,211,238,0.35)]',
      featuredCard:
        'rounded-2xl bg-[#171230] border-2 border-[#F43F5E]/55 shadow-[0_0_34px_-12px_rgba(244,63,94,0.35)] hover:border-[#22D3EE]',
      callout: 'rounded-lg bg-[#0D0A1D] border border-[#22D3EE]/30',
      displayFont: 'font-space',
      bodyFont: 'font-sans',
      monoFont: 'font-retro-mono',
      heading: 'text-[#F8FAFC]',
      bodyText: 'text-[#CBD5E1]',
      mutedText: 'text-[#94A3B8]',
      accentText: 'text-[#22D3EE]',
      verifiedText: 'text-[#4ADE80]',
      verifiedBadge: 'text-[#4ADE80]',
      divider: 'border-white/12',
      controlShell: 'rounded-xl bg-[#1A1533] border border-[#22D3EE]/25 p-1.5',
      activeTab: 'rounded-lg bg-[#22D3EE] text-[#090714] font-semibold',
      inactiveTab: 'text-[#CBD5E1] hover:text-white',
      primaryBtn:
        'rounded-lg bg-[#22D3EE] hover:bg-[#06B6D4] text-[#090714] font-semibold shadow-[0_0_18px_rgba(34,211,238,0.4)]',
      secondaryBtn:
        'rounded-lg border border-[#F43F5E]/60 bg-[#F43F5E]/15 hover:bg-[#F43F5E]/25 text-[#FDA4AF]',
      timelineSpine: 'bg-gradient-to-b from-[#22D3EE] via-[#F43F5E] to-transparent',
      timelineNode: 'rounded-sm bg-[#22D3EE] ring-4 ring-[#22D3EE]/25',
      modalSurface: 'rounded-2xl bg-[#141028] border-2 border-[#22D3EE]/50 text-white',
      modalHeader: 'bg-[#0B0818] text-white border-b border-[#22D3EE]/30',
      cornerHint: 'retro',
    },
  },
  {
    id: 'indie-zine',
    name: 'Indie Zine',
    tagline: 'Tilted Polaroid scrapbook collage',
    styleGroup: 'Indie & Art',
    styleBadge: 'Indie',
    layoutVariant: 'zine-scrapbook',
    layoutLabel: 'Scrapbook',
    isDark: false,
    preview: {
      canvas: '#FFF9EC',
      surface: '#FFFFFF',
      accent: '#F97316',
      ink: '#18181B',
      radiusClass: 'rounded-xl',
    },
    shell: {
      headerBg: 'bg-[#18181B]/95',
      headerBorder: 'border-[#F97316]/60',
      accentHex: '#F97316',
      canvasBg: '#FFF9EC',
    },
    classes: {
      wrapper: 'theme-bg-indie-dots rounded-[28px] p-4 sm:p-6 border-2 border-[#18181B]',
      heroCard:
        'rounded-[24px] bg-[#FFFFFF] text-[#18181B] border-2 border-[#18181B] shadow-[8px_8px_0px_#18181B]',
      heroPortraitFrame:
        'rounded-[20px] border-2 border-[#18181B] bg-[#FFE8C2] shadow-[6px_6px_0px_#F97316]',
      portraitCaption: 'bg-[#FFF9EC] text-[#18181B] border-2 border-[#18181B]',
      statTile: 'rounded-xl bg-[#FFF4D9] border-2 border-[#18181B] shadow-[3px_3px_0px_#18181B]',
      card: 'rounded-[20px] bg-white border-2 border-[#18181B] shadow-[6px_6px_0px_#18181B] hover:shadow-[9px_9px_0px_#F97316]',
      featuredCard:
        'rounded-[24px] bg-[#FFFDF7] border-2 border-[#18181B] shadow-[8px_8px_0px_#2563EB] hover:shadow-[10px_10px_0px_#F97316]',
      callout: 'rounded-xl bg-[#FEF3C7]/75 border-2 border-[#18181B]',
      displayFont: 'font-bricolage',
      bodyFont: 'font-sans',
      monoFont: 'font-mono',
      heading: 'text-[#18181B]',
      bodyText: 'text-[#27272A]',
      mutedText: 'text-[#52525B]',
      accentText: 'text-[#EA580C]',
      verifiedText: 'text-[#15803D]',
      verifiedBadge: 'text-[#15803D]',
      divider: 'border-[#18181B]/20',
      controlShell: 'rounded-xl bg-[#FDE68A] border-2 border-[#18181B] p-1.5',
      activeTab: 'rounded-lg bg-[#18181B] text-[#FFF9EC] font-semibold',
      inactiveTab: 'text-[#18181B] hover:bg-white/60',
      primaryBtn:
        'rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white border-2 border-[#18181B] shadow-[3px_3px_0px_#18181B]',
      secondaryBtn:
        'rounded-xl bg-[#FFFFFF] hover:bg-[#FEF3C7] text-[#18181B] border-2 border-[#18181B] shadow-[3px_3px_0px_#18181B]',
      timelineSpine: 'bg-[#18181B]',
      timelineNode: 'rounded-md bg-[#F97316] border-2 border-[#18181B]',
      modalSurface:
        'rounded-[24px] bg-[#FFFDF7] border-2 border-[#18181B] shadow-[10px_10px_0px_#18181B]',
      modalHeader: 'bg-[#18181B] text-[#FFF9EC]',
      cornerHint: 'zine',
    },
  },
  {
    id: 'retro-mac',
    name: 'Classic 90s Studio',
    tagline: 'Platinum desktop windows collage',
    styleGroup: 'Retro & Classic',
    styleBadge: '90s Classic',
    layoutVariant: 'retro-desktop',
    layoutLabel: 'Windows',
    isDark: false,
    preview: {
      canvas: '#DFE4EC',
      surface: '#F4F6F9',
      accent: '#1D4ED8',
      ink: '#111827',
      radiusClass: 'rounded-lg',
    },
    shell: {
      headerBg: 'bg-[#1E2430]/95',
      headerBorder: 'border-[#3B4559]',
      accentHex: '#3B82F6',
      canvasBg: '#DFE4EC',
    },
    classes: {
      wrapper: 'bg-transparent',
      heroCard:
        'rounded-2xl bg-[#F4F6F9] text-[#111827] border-2 border-[#374151] shadow-[inset_2px_2px_0px_#FFFFFF,inset_-2px_-2px_0px_#B8C1CE,6px_6px_0px_rgba(31,41,55,0.22)]',
      heroPortraitFrame:
        'rounded-xl border-2 border-[#374151] bg-[#E5E9F0] p-1.5 shadow-[inset_1px_1px_0px_#FFFFFF,4px_4px_0px_rgba(29,78,216,0.25)]',
      portraitCaption: 'bg-[#F4F6F9] text-[#111827] border border-[#4B5563]',
      statTile: 'rounded-lg bg-white border border-[#9CA3AF] shadow-[inset_1px_1px_0px_#E5E7EB]',
      card: 'rounded-xl bg-[#F9FAFB] border-2 border-[#4B5563] shadow-[inset_2px_2px_0px_#FFFFFF,4px_4px_0px_rgba(31,41,55,0.18)] hover:border-[#1D4ED8]',
      featuredCard:
        'rounded-2xl bg-white border-2 border-[#1F2937] shadow-[inset_2px_2px_0px_#FFFFFF,5px_5px_0px_rgba(29,78,216,0.28)]',
      callout: 'rounded-lg bg-[#EFF4FF] border border-[#93C5FD]',
      displayFont: 'font-space',
      bodyFont: 'font-sans',
      monoFont: 'font-retro-mono',
      heading: 'text-[#111827]',
      bodyText: 'text-[#374151]',
      mutedText: 'text-[#6B7280]',
      accentText: 'text-[#1D4ED8]',
      verifiedText: 'text-[#047857]',
      verifiedBadge: 'text-[#047857]',
      divider: 'border-[#CBD5E1]',
      controlShell: 'rounded-xl bg-[#CFD6E2] border border-[#94A3B8] p-1',
      activeTab: 'rounded-lg bg-[#1D4ED8] text-white shadow-xs',
      inactiveTab: 'text-[#1F2937] hover:bg-white/70',
      primaryBtn: 'rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white border border-[#1E3A8A]',
      secondaryBtn: 'rounded-lg bg-white hover:bg-[#F3F4F6] text-[#111827] border border-[#4B5563]',
      timelineSpine: 'bg-[#64748B]',
      timelineNode: 'rounded-sm bg-[#1D4ED8] border-2 border-white',
      modalSurface: 'rounded-2xl bg-[#F4F6F9] border-2 border-[#1F2937]',
      modalHeader: 'bg-[#1D4ED8] text-white',
      cornerHint: 'retro',
    },
  },
  {
    id: 'midnight-gold',
    name: 'Noir Prestige',
    tagline: 'Centered portrait & cinema mosaic',
    styleGroup: 'Executive',
    styleBadge: 'Luxury',
    layoutVariant: 'cinema-spotlight',
    layoutLabel: 'Cinema',
    isDark: true,
    preview: {
      canvas: '#0A0B0F',
      surface: '#14161E',
      accent: '#D4AF37',
      ink: '#F9F5EB',
      radiusClass: 'rounded-3xl',
    },
    shell: {
      headerBg: 'bg-[#090A0E]/95',
      headerBorder: 'border-[#D4AF37]/25',
      accentHex: '#D4AF37',
      canvasBg: '#0C0E14',
    },
    classes: {
      wrapper: 'theme-bg-noir-gold rounded-[32px] p-4 sm:p-6 border border-[#D4AF37]/20',
      heroCard:
        'rounded-[32px] bg-[#12141C]/95 text-[#FBF7EE] border border-[#D4AF37]/30 shadow-[0_30px_80px_-24px_rgba(0,0,0,0.85)]',
      heroPortraitFrame:
        'rounded-[26px] border border-[#D4AF37]/45 bg-[#191C26] shadow-[0_24px_60px_-20px_rgba(212,175,55,0.22)]',
      portraitCaption: 'bg-[#12141C]/90 text-[#F3D88B] border border-[#D4AF37]/30',
      statTile: 'rounded-2xl bg-white/[0.04] border border-[#D4AF37]/20',
      card: 'rounded-[24px] bg-[#141720]/95 border border-white/10 shadow-[0_14px_38px_-18px_rgba(0,0,0,0.65)] hover:border-[#D4AF37]/55',
      featuredCard:
        'rounded-[28px] bg-[#161923] border border-[#D4AF37]/35 shadow-[0_22px_60px_-24px_rgba(212,175,55,0.2)]',
      callout: 'rounded-2xl bg-white/[0.04] border border-[#D4AF37]/20',
      displayFont: 'font-playfair',
      bodyFont: 'font-sans',
      monoFont: 'font-mono',
      heading: 'text-[#FBF7EE]',
      bodyText: 'text-[#CBD5E1]',
      mutedText: 'text-[#94A3B8]',
      accentText: 'text-[#E5C158]',
      verifiedText: 'text-[#34D399]',
      verifiedBadge: 'text-[#34D399]',
      divider: 'border-white/10',
      controlShell: 'rounded-2xl bg-white/[0.06] border border-white/10 p-1.5',
      activeTab: 'rounded-xl bg-[#D4AF37] text-[#0A0B0F] font-semibold',
      inactiveTab: 'text-slate-300 hover:text-white',
      primaryBtn:
        'rounded-xl bg-[#D4AF37] hover:bg-[#C29B27] text-[#0A0B0F] font-semibold shadow-[0_8px_22px_-6px_rgba(212,175,55,0.45)]',
      secondaryBtn:
        'rounded-xl border border-[#D4AF37]/35 bg-[#D4AF37]/10 hover:bg-[#D4AF37]/20 text-[#F3D88B]',
      timelineSpine: 'bg-gradient-to-b from-[#D4AF37] via-[#D4AF37]/35 to-transparent',
      timelineNode: 'rounded-full bg-[#D4AF37] ring-4 ring-[#D4AF37]/20',
      modalSurface: 'rounded-[28px] bg-[#141720] border border-[#D4AF37]/35 text-[#FBF7EE]',
      modalHeader: 'bg-[#0C0E14] text-[#FBF7EE] border-b border-[#D4AF37]/25',
      cornerHint: 'curved',
    },
  },
];

export const PORTFOLIO_THEME_IDS: PortfolioThemeId[] = PORTFOLIO_THEMES.map((t) => t.id);

export function isValidPortfolioTheme(value: unknown): value is PortfolioThemeId {
  return typeof value === 'string' && PORTFOLIO_THEME_IDS.includes(value as PortfolioThemeId);
}

export function getPortfolioTheme(id?: string | null): PortfolioThemeSpec {
  return PORTFOLIO_THEMES.find((t) => t.id === id) ?? PORTFOLIO_THEMES[0];
}

/**
 * Deterministic fallback portrait for students who have not uploaded a custom photo yet.
 */
export function getDefaultPortraitForStudent(fullName: string, portraitUrl?: string | null): string {
  if (portraitUrl && portraitUrl.trim().length > 0) return portraitUrl;
  const lower = fullName.toLowerCase();
  const femaleHints = ['aanya', 'meera', 'priya', 'ananya', 'diya', 'neha', 'sara', 'elena', 'kavya', 'riya'];
  if (femaleHints.some((h) => lower.includes(h))) {
    return CURATED_PORTRAITS[0].url;
  }
  return CURATED_PORTRAITS[1].url;
}
