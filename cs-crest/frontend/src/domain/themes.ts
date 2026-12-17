export type PortfolioThemeId =
  | 'executive-obsidian'
  | 'editorial-ivory'
  | 'retro-arcade'
  | 'indie-zine'
  | 'old-school-press'
  | 'retro-mac'
  | 'midnight-gold'
  | 'botanical-studio'
  | 'swiss-minimal'
  | 'sunset-atelier'
  | 'coastal-glass'
  | 'emerald-ivy';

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
    id: 'old-school-press',
    name: 'Old School Broadsheet',
    tagline: 'Masthead headline & archival folio',
    styleGroup: 'Retro & Classic',
    styleBadge: 'Old School',
    layoutVariant: 'swiss-folio',
    layoutLabel: 'Folio',
    isDark: false,
    preview: {
      canvas: '#F2EBDC',
      surface: '#FBF7EE',
      accent: '#7C2D12',
      ink: '#1C1917',
      radiusClass: 'rounded-md',
    },
    shell: {
      headerBg: 'bg-[#211C17]/95',
      headerBorder: 'border-[#4A3F34]',
      accentHex: '#B45309',
      canvasBg: '#F2EBDC',
    },
    classes: {
      wrapper: 'theme-bg-broadsheet rounded-xl p-4 sm:p-6 border border-[#C8BBA4]',
      heroCard:
        'rounded-xl bg-[#FBF7EE] text-[#1C1917] border-2 border-double border-[#8C7B63] shadow-[0_14px_34px_-18px_rgba(40,30,15,0.2)]',
      heroPortraitFrame:
        'rounded-lg border-2 border-[#8C7B63] p-1.5 bg-[#F2EBDC] shadow-[0_12px_28px_-12px_rgba(40,30,15,0.28)]',
      portraitCaption: 'bg-[#FBF7EE]/95 text-[#292524] border border-[#B8A98E]',
      statTile: 'rounded-lg bg-[#F4ECDD] border border-[#D4C7B0]',
      card: 'rounded-xl bg-[#FBF7EE] border border-[#CFC2AA] shadow-[0_8px_22px_-14px_rgba(40,30,15,0.16)] hover:border-[#7C2D12]',
      featuredCard:
        'rounded-xl bg-[#FCF9F2] border-2 border-double border-[#9A8970] shadow-[0_14px_30px_-16px_rgba(40,30,15,0.18)]',
      callout: 'rounded-lg bg-[#F3EBDC] border border-[#D6C9B2] italic',
      displayFont: 'font-newsreader',
      bodyFont: 'font-newsreader',
      monoFont: 'font-retro-mono',
      heading: 'text-[#1C1917]',
      bodyText: 'text-[#3A342E]',
      mutedText: 'text-[#6B6155]',
      accentText: 'text-[#7C2D12]',
      verifiedText: 'text-[#14532D]',
      verifiedBadge: 'text-[#14532D]',
      divider: 'border-[#D4C7B0]',
      controlShell: 'rounded-lg bg-[#E9DFCD] border border-[#CFC2AA] p-1',
      activeTab: 'rounded-md bg-[#FBF7EE] text-[#1C1917] border border-[#B8A98E]',
      inactiveTab: 'text-[#574E44] hover:text-[#1C1917]',
      primaryBtn: 'rounded-lg bg-[#7C2D12] hover:bg-[#5E210D] text-[#FBF7EE]',
      secondaryBtn:
        'rounded-lg border border-[#9A8970] bg-[#F3EBDC] hover:bg-[#EAE0CE] text-[#1C1917]',
      timelineSpine: 'bg-[#9A8970]',
      timelineNode: 'rounded-none rotate-45 bg-[#7C2D12]',
      modalSurface: 'rounded-xl bg-[#FBF7EE] border-2 border-double border-[#8C7B63]',
      modalHeader: 'bg-[#231D17] text-[#FBF7EE]',
      cornerHint: 'editorial',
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
  {
    id: 'botanical-studio',
    name: 'Botanical Studio',
    tagline: 'Organic gallery stage & wide frames',
    styleGroup: 'Indie & Art',
    styleBadge: 'Organic',
    layoutVariant: 'cinema-spotlight',
    layoutLabel: 'Cinema',
    isDark: false,
    preview: {
      canvas: '#EEF3EE',
      surface: '#FCFDFB',
      accent: '#C2593F',
      ink: '#153429',
      radiusClass: 'rounded-3xl',
    },
    shell: {
      headerBg: 'bg-[#142B22]/95',
      headerBorder: 'border-[#274B3D]',
      accentHex: '#D97757',
      canvasBg: '#EEF3EE',
    },
    classes: {
      wrapper: 'theme-bg-botanical rounded-[32px]',
      heroCard:
        'rounded-[34px] bg-[#163329] text-[#F6FAF7] border border-[#2A5344] shadow-[0_26px_64px_-24px_rgba(18,52,40,0.42)]',
      heroPortraitFrame:
        'rounded-[28px] border border-[#467967]/50 bg-[#1F4437] shadow-[0_22px_50px_-18px_rgba(8,26,20,0.55)]',
      portraitCaption: 'bg-[#163329]/90 text-[#DCEEE4] border border-white/15',
      statTile: 'rounded-2xl bg-white/[0.08] border border-white/12',
      card: 'rounded-[26px] bg-[#FCFDFB] border border-[#D6E2D9] shadow-[0_12px_34px_-18px_rgba(21,52,41,0.12)] hover:border-[#C2593F]/60',
      featuredCard:
        'rounded-[30px] bg-[#FCFDFB] border border-[#C6D8CB] shadow-[0_20px_48px_-22px_rgba(21,52,41,0.16)]',
      callout: 'rounded-2xl bg-[#F2F7F3] border border-[#DCE8DF]',
      displayFont: 'font-display',
      bodyFont: 'font-sans',
      monoFont: 'font-mono',
      heading: 'text-[#153429]',
      bodyText: 'text-[#365146]',
      mutedText: 'text-[#5E786D]',
      accentText: 'text-[#C2593F]',
      verifiedText: 'text-[#15803D]',
      verifiedBadge: 'text-[#15803D]',
      divider: 'border-[#DCE8DF]',
      controlShell: 'rounded-2xl bg-[#DCE7DE] p-1.5',
      activeTab: 'rounded-xl bg-[#FCFDFB] text-[#153429] shadow-sm',
      inactiveTab: 'text-[#3D594E] hover:text-[#153429]',
      primaryBtn: 'rounded-xl bg-[#C2593F] hover:bg-[#A64831] text-white',
      secondaryBtn:
        'rounded-xl border border-white/20 bg-white/10 hover:bg-white/18 text-white',
      timelineSpine: 'bg-gradient-to-b from-[#163329] via-[#9BB8A8] to-transparent',
      timelineNode: 'rounded-full bg-[#C2593F] ring-4 ring-[#FDE8E2]',
      modalSurface: 'rounded-[28px] bg-[#FCFDFB] border border-[#C6D8CB]',
      modalHeader: 'bg-[#163329] text-white',
      cornerHint: 'curved',
    },
  },
  {
    id: 'swiss-minimal',
    name: 'Swiss International',
    tagline: 'Monumental masthead & modular grid',
    styleGroup: 'Editorial',
    styleBadge: 'Minimal',
    layoutVariant: 'swiss-folio',
    layoutLabel: 'Folio',
    isDark: false,
    preview: {
      canvas: '#FFFFFF',
      surface: '#F7F7F8',
      accent: '#E11D48',
      ink: '#09090B',
      radiusClass: 'rounded-2xl',
    },
    shell: {
      headerBg: 'bg-[#0A0A0C]/95',
      headerBorder: 'border-[#27272A]',
      accentHex: '#E11D48',
      canvasBg: '#FAFAFB',
    },
    classes: {
      wrapper: 'theme-bg-swiss-grid rounded-[28px]',
      heroCard:
        'rounded-[28px] bg-white text-[#09090B] border border-[#E4E4E7] shadow-[0_20px_54px_-28px_rgba(0,0,0,0.14)]',
      heroPortraitFrame:
        'rounded-[22px] border border-[#D4D4D8] bg-[#F4F4F5] shadow-[0_18px_40px_-20px_rgba(0,0,0,0.2)]',
      portraitCaption: 'bg-white/95 text-[#09090B] border border-[#E4E4E7]',
      statTile: 'rounded-2xl bg-[#F4F4F5] border border-[#E4E4E7]',
      card: 'rounded-[22px] bg-white border border-[#E4E4E7] shadow-[0_8px_24px_-16px_rgba(0,0,0,0.1)] hover:border-[#09090B]',
      featuredCard:
        'rounded-[26px] bg-white border-2 border-[#09090B] shadow-[0_16px_42px_-24px_rgba(0,0,0,0.16)]',
      callout: 'rounded-xl bg-[#FAFAFA] border border-[#E4E4E7]',
      displayFont: 'font-space',
      bodyFont: 'font-sans',
      monoFont: 'font-mono',
      heading: 'text-[#09090B]',
      bodyText: 'text-[#3F3F46]',
      mutedText: 'text-[#71717A]',
      accentText: 'text-[#E11D48]',
      verifiedText: 'text-[#0F766E]',
      verifiedBadge: 'text-[#0F766E]',
      divider: 'border-[#E4E4E7]',
      controlShell: 'rounded-2xl bg-[#F4F4F5] p-1.5',
      activeTab: 'rounded-xl bg-[#09090B] text-white',
      inactiveTab: 'text-[#52525B] hover:text-[#09090B]',
      primaryBtn: 'rounded-xl bg-[#E11D48] hover:bg-[#BE123C] text-white',
      secondaryBtn:
        'rounded-xl border border-[#D4D4D8] bg-white hover:border-[#09090B] text-[#09090B]',
      timelineSpine: 'bg-[#09090B]',
      timelineNode: 'rounded-full bg-[#E11D48] ring-4 ring-[#FFE4E6]',
      modalSurface: 'rounded-[26px] bg-white border border-[#D4D4D8]',
      modalHeader: 'bg-[#09090B] text-white',
      cornerHint: 'curved',
    },
  },
  {
    id: 'sunset-atelier',
    name: 'Sunset Atelier',
    tagline: 'Warm coral artbook & pinboard',
    styleGroup: 'Indie & Art',
    styleBadge: 'Warm Art',
    layoutVariant: 'zine-scrapbook',
    layoutLabel: 'Scrapbook',
    isDark: false,
    preview: {
      canvas: '#FFF5EF',
      surface: '#2A1826',
      accent: '#E15B64',
      ink: '#FFF8F3',
      radiusClass: 'rounded-3xl',
    },
    shell: {
      headerBg: 'bg-[#261522]/95',
      headerBorder: 'border-[#47293F]',
      accentHex: '#F97360',
      canvasBg: '#FFF5EF',
    },
    classes: {
      wrapper: 'theme-bg-sunset rounded-[32px]',
      heroCard:
        'rounded-[34px] bg-gradient-to-br from-[#2B1726] via-[#3A1E30] to-[#231320] text-[#FFF8F4] border border-[#F59E0B]/25 shadow-[0_28px_68px_-24px_rgba(48,20,38,0.5)]',
      heroPortraitFrame:
        'rounded-[28px] border border-[#FBBF24]/35 bg-[#3B2133] shadow-[0_24px_52px_-18px_rgba(0,0,0,0.55)]',
      portraitCaption: 'bg-[#2B1726]/90 text-[#FDE6D8] border border-white/15',
      statTile: 'rounded-2xl bg-white/[0.08] border border-white/12',
      card: 'rounded-[26px] bg-[#FFFDFB] border border-[#F2DCD0] shadow-[0_12px_34px_-18px_rgba(115,45,62,0.14)] hover:border-[#E15B64]',
      featuredCard:
        'rounded-[30px] bg-[#FFFDFB] border border-[#EFCAC0] shadow-[0_20px_50px_-22px_rgba(180,68,85,0.18)]',
      callout: 'rounded-2xl bg-[#FFF4EE] border border-[#F5DDD0]',
      displayFont: 'font-bricolage',
      bodyFont: 'font-sans',
      monoFont: 'font-mono',
      heading: 'text-[#2B1726]',
      bodyText: 'text-[#573A4A]',
      mutedText: 'text-[#876577]',
      accentText: 'text-[#D94657]',
      verifiedText: 'text-[#0F766E]',
      verifiedBadge: 'text-[#0F766E]',
      divider: 'border-[#F3DFD4]',
      controlShell: 'rounded-2xl bg-[#F6E4DA] p-1.5',
      activeTab: 'rounded-xl bg-white text-[#2B1726] shadow-sm',
      inactiveTab: 'text-[#6D4D5E] hover:text-[#2B1726]',
      primaryBtn:
        'rounded-xl bg-gradient-to-r from-[#E15B64] to-[#F59E0B] hover:opacity-95 text-white shadow-[0_8px_22px_-6px_rgba(225,91,100,0.5)]',
      secondaryBtn:
        'rounded-xl border border-white/20 bg-white/10 hover:bg-white/18 text-white',
      timelineSpine: 'bg-gradient-to-b from-[#E15B64] via-[#F59E0B]/50 to-transparent',
      timelineNode: 'rounded-full bg-[#E15B64] ring-4 ring-[#FFE4E6]',
      modalSurface: 'rounded-[28px] bg-[#FFFDFB] border border-[#F2DCD0]',
      modalHeader: 'bg-[#2B1726] text-white',
      cornerHint: 'curved',
    },
  },
  {
    id: 'coastal-glass',
    name: 'Nordic Glacier',
    tagline: 'Frosted glass bento & fjord tones',
    styleGroup: 'Executive',
    styleBadge: 'Glass',
    layoutVariant: 'bento-collage',
    layoutLabel: 'Bento',
    isDark: false,
    preview: {
      canvas: '#ECF5FC',
      surface: '#FFFFFF',
      accent: '#0284C7',
      ink: '#0F2942',
      radiusClass: 'rounded-3xl',
    },
    shell: {
      headerBg: 'bg-[#0C2238]/95',
      headerBorder: 'border-[#1E4366]',
      accentHex: '#38BDF8',
      canvasBg: '#ECF5FC',
    },
    classes: {
      wrapper: 'theme-bg-glacier rounded-[32px]',
      heroCard:
        'rounded-[34px] bg-white/88 text-[#0F2942] border border-[#CBE0F2] shadow-[0_24px_60px_-24px_rgba(12,56,98,0.18)]',
      heroPortraitFrame:
        'rounded-[28px] border border-[#BBD8F0] bg-[#E3F0FB] shadow-[0_20px_48px_-18px_rgba(2,132,199,0.22)]',
      portraitCaption: 'bg-white/92 text-[#0F2942] border border-[#CBE0F2]',
      statTile: 'rounded-2xl bg-[#F2F8FD] border border-[#D4E6F5]',
      card: 'rounded-[26px] bg-white/92 border border-[#D2E4F3] shadow-[0_12px_32px_-18px_rgba(12,56,98,0.12)] hover:border-[#0284C7]',
      featuredCard:
        'rounded-[30px] bg-white/95 border border-[#B4D4EE] shadow-[0_18px_46px_-22px_rgba(2,132,199,0.18)]',
      callout: 'rounded-2xl bg-[#F0F7FD] border border-[#D4E6F5]',
      displayFont: 'font-space',
      bodyFont: 'font-sans',
      monoFont: 'font-mono',
      heading: 'text-[#0F2942]',
      bodyText: 'text-[#36536E]',
      mutedText: 'text-[#62809B]',
      accentText: 'text-[#0284C7]',
      verifiedText: 'text-[#0F766E]',
      verifiedBadge: 'text-[#0F766E]',
      divider: 'border-[#D7E7F5]',
      controlShell: 'rounded-2xl bg-[#DCEBF7] p-1.5',
      activeTab: 'rounded-xl bg-white text-[#0F2942] shadow-sm',
      inactiveTab: 'text-[#3F607D] hover:text-[#0F2942]',
      primaryBtn: 'rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white',
      secondaryBtn:
        'rounded-xl border border-[#BBD8F0] bg-[#F2F8FD] hover:border-[#0284C7] text-[#0F2942]',
      timelineSpine: 'bg-gradient-to-b from-[#0284C7] via-[#93C5FD] to-transparent',
      timelineNode: 'rounded-full bg-[#0284C7] ring-4 ring-[#E0F2FE]',
      modalSurface: 'rounded-[28px] bg-white border border-[#CBE0F2]',
      modalHeader: 'bg-[#0F2942] text-white',
      cornerHint: 'curved',
    },
  },
  {
    id: 'emerald-ivy',
    name: 'Ivy League Heritage',
    tagline: 'Racing green left-portrait lookbook',
    styleGroup: 'Editorial',
    styleBadge: 'Heritage',
    layoutVariant: 'editorial-spread',
    layoutLabel: 'Lookbook',
    isDark: false,
    preview: {
      canvas: '#F6F3EA',
      surface: '#113326',
      accent: '#B08938',
      ink: '#F8F5EC',
      radiusClass: 'rounded-3xl',
    },
    shell: {
      headerBg: 'bg-[#0E291F]/95',
      headerBorder: 'border-[#B08938]/35',
      accentHex: '#C9A24B',
      canvasBg: '#F6F3EA',
    },
    classes: {
      wrapper: 'bg-transparent',
      heroCard:
        'rounded-[32px] bg-[#113326] text-[#F9F6EE] border border-[#B08938]/40 shadow-[0_28px_68px_-24px_rgba(14,41,31,0.48)]',
      heroPortraitFrame:
        'rounded-[26px] border border-[#C9A24B]/55 bg-[#184433] shadow-[0_22px_52px_-18px_rgba(0,0,0,0.5)]',
      portraitCaption: 'bg-[#113326]/90 text-[#EED79C] border border-[#C9A24B]/35',
      statTile: 'rounded-2xl bg-white/[0.07] border border-[#C9A24B]/25',
      card: 'rounded-[24px] bg-[#FFFDF8] border border-[#E2DAC9] shadow-[0_12px_32px_-18px_rgba(17,51,38,0.12)] hover:border-[#B08938]',
      featuredCard:
        'rounded-[28px] bg-[#FFFDF8] border border-[#D4C4A1] shadow-[0_20px_50px_-24px_rgba(17,51,38,0.16)]',
      callout: 'rounded-2xl bg-[#F7F3E9] border border-[#E6DCC8]',
      displayFont: 'font-display',
      bodyFont: 'font-sans',
      monoFont: 'font-mono',
      heading: 'text-[#113326]',
      bodyText: 'text-[#394A41]',
      mutedText: 'text-[#6B756E]',
      accentText: 'text-[#9A7428]',
      verifiedText: 'text-[#115E3C]',
      verifiedBadge: 'text-[#115E3C]',
      divider: 'border-[#E6DEC9]',
      controlShell: 'rounded-2xl bg-[#E9E2D1] p-1.5',
      activeTab: 'rounded-xl bg-[#FFFDF8] text-[#113326] shadow-sm',
      inactiveTab: 'text-[#4D5E55] hover:text-[#113326]',
      primaryBtn: 'rounded-xl bg-[#B08938] hover:bg-[#96732B] text-white',
      secondaryBtn:
        'rounded-xl border border-[#C9A24B]/40 bg-white/[0.08] hover:bg-white/[0.15] text-[#F9F6EE]',
      timelineSpine: 'bg-gradient-to-b from-[#113326] via-[#C9A24B] to-transparent',
      timelineNode: 'rounded-full bg-[#B08938] ring-4 ring-[#F5ECD4]',
      modalSurface: 'rounded-[28px] bg-[#FFFDF8] border border-[#D4C4A1]',
      modalHeader: 'bg-[#113326] text-[#F9F6EE]',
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
