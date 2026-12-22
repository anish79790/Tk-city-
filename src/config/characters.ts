import { NAMES } from './names';

export type CharacterHairStyle = 'messy_short' | 'bob_cut' | 'side_part' | 'ponytail';
export type CharacterAccessory = 'glasses' | 'bag' | 'cap' | 'torch_strap';
export type CharacterOutfitId = 'day' | 'night' | 'finale';
export type CharacterBottomStyle = 'shorts' | 'skirt';

export interface CharacterOutfitPalette {
  label: string;
  shirtHex: string;
  shirtAccentHex: string;
  collarHex: string;
  bottomHex: string;
  sockHex: string;
  shoeHex: string;
  soleHex: string;
  scarfHex?: string;
  stripedShirt?: boolean;
}

export interface CharacterConfig {
  id: string;
  displayName: string;
  role: string;
  /** Target standing height in metres (~1.30 m, ~5.5 heads tall). */
  ageHeight: number;
  skinTone: string;
  blushTone: string;
  eyeColor: string;
  hairStyle: CharacterHairStyle;
  hairColor: string;
  hairHighlight: string;
  bottomStyle: CharacterBottomStyle;
  accessories: CharacterAccessory[];
  defaultOutfit: CharacterOutfitId;
  outfits: Record<CharacterOutfitId, CharacterOutfitPalette>;
}

/**
 * Centralized human character definitions for Tsukimidai Nights.
 * Preserves existing gameplay & cutscene character IDs ('player', 'survivor')
 * while showcasing all 4 hair styles, shorts & pleated skirt silhouettes,
 * 3 swappable outfits (day / night / finale), and all 4 accessories.
 */
export const CHARACTER_CONFIGS: Record<string, CharacterConfig> = {
  player: {
    id: 'player',
    displayName: NAMES.player,
    role: 'Playable Protagonist',
    ageHeight: 1.3,
    skinTone: '#ffe0c4',
    blushTone: '#f29388',
    eyeColor: '#365c96',
    hairStyle: 'messy_short',
    hairColor: '#272530',
    hairHighlight: '#47455c',
    bottomStyle: 'shorts',
    accessories: ['bag', 'torch_strap'],
    defaultOutfit: 'day',
    outfits: {
      day: {
        label: 'Summer Day',
        shirtHex: '#f0c850',
        shirtAccentHex: '#d9a936',
        collarHex: '#faf6ee',
        bottomHex: '#374c6b',
        sockHex: '#f7f5f0',
        shoeHex: '#4f82bd',
        soleHex: '#f0ece2',
        stripedShirt: false,
      },
      night: {
        label: 'Night Watch',
        shirtHex: '#436ea6',
        shirtAccentHex: '#2f5382',
        collarHex: '#f4eee0',
        bottomHex: '#2c394d',
        sockHex: '#ebe7de',
        shoeHex: '#cf5748',
        soleHex: '#eee8dc',
        scarfHex: '#df6b50',
      },
      finale: {
        label: 'Summit Finale',
        shirtHex: '#334873',
        shirtAccentHex: '#233354',
        collarHex: '#f8e6bd',
        bottomHex: '#242f42',
        sockHex: '#efe9dd',
        shoeHex: '#d4614c',
        soleHex: '#f4eedf',
        scarfHex: '#e6a84c',
      },
    },
  },

  survivor: {
    id: 'survivor',
    displayName: NAMES.survivor,
    role: 'Urayama Shrine Survivor',
    ageHeight: 1.62,
    skinTone: '#f4d2b6',
    blushTone: '#df9586',
    eyeColor: '#4c6648',
    hairStyle: 'side_part',
    hairColor: '#3d2c22',
    hairHighlight: '#6b4e3c',
    bottomStyle: 'shorts',
    accessories: ['bag', 'glasses'],
    defaultOutfit: 'night',
    outfits: {
      day: {
        label: 'Shrine Day',
        shirtHex: '#5b765f',
        shirtAccentHex: '#435847',
        collarHex: '#e8dec9',
        bottomHex: '#423f3b',
        sockHex: '#dcd4c6',
        shoeHex: '#5e3f2d',
        soleHex: '#2e2925',
        scarfHex: '#c26842',
      },
      night: {
        label: 'Lantern Vigil',
        shirtHex: '#4a6456',
        shirtAccentHex: '#354a3f',
        collarHex: '#e6d8be',
        bottomHex: '#383b42',
        sockHex: '#d8d1c4',
        shoeHex: '#593b2a',
        soleHex: '#2b2622',
        scarfHex: '#b85c3e',
      },
      finale: {
        label: 'Dawn Return',
        shirtHex: '#c7b493',
        shirtAccentHex: '#a5906e',
        collarHex: '#f5efe2',
        bottomHex: '#42403e',
        sockHex: '#ede7dc',
        shoeHex: '#694934',
        soleHex: '#332d28',
        scarfHex: '#d48244',
      },
    },
  },

  classmate: {
    id: 'classmate',
    displayName: 'Aoi',
    role: 'Hillside Classmate',
    ageHeight: 1.28,
    skinTone: '#ffe6d0',
    blushTone: '#f49999',
    eyeColor: '#784c34',
    hairStyle: 'bob_cut',
    hairColor: '#2e2736',
    hairHighlight: '#524763',
    bottomStyle: 'skirt',
    accessories: ['bag'],
    defaultOutfit: 'day',
    outfits: {
      day: {
        label: 'School Uniform',
        shirtHex: '#f5f2ea',
        shirtAccentHex: '#344c75',
        collarHex: '#2f4770',
        bottomHex: '#2d3f61',
        sockHex: '#faf9f5',
        shoeHex: '#543b30',
        soleHex: '#2b2421',
        scarfHex: '#cc4b4b',
      },
      night: {
        label: 'Evening Cardigan',
        shirtHex: '#e6d5bc',
        shirtAccentHex: '#c9b393',
        collarHex: '#faf6ee',
        bottomHex: '#2b3a57',
        sockHex: '#f5f2eb',
        shoeHex: '#4d372d',
        soleHex: '#2b2421',
        scarfHex: '#b84c5c',
      },
      finale: {
        label: 'Morning Sky',
        shirtHex: '#8d9ec9',
        shirtAccentHex: '#6c7eab',
        collarHex: '#fcfaf5',
        bottomHex: '#30405e',
        sockHex: '#faf8f2',
        shoeHex: '#61463a',
        soleHex: '#e8e2d5',
        scarfHex: '#f2c166',
      },
    },
  },

  runner: {
    id: 'runner',
    displayName: 'Sora',
    role: 'Hillside Track Scout',
    ageHeight: 1.29,
    skinTone: '#f5cfa8',
    blushTone: '#e88b7d',
    eyeColor: '#2d7a72',
    hairStyle: 'ponytail',
    hairColor: '#61382a',
    hairHighlight: '#8f5844',
    bottomStyle: 'shorts',
    accessories: ['cap', 'torch_strap'],
    defaultOutfit: 'day',
    outfits: {
      day: {
        label: 'Track Practice',
        shirtHex: '#df6452',
        shirtAccentHex: '#f5efe2',
        collarHex: '#f5efe2',
        bottomHex: '#343b47',
        sockHex: '#f5f5f2',
        shoeHex: '#3f8a7d',
        soleHex: '#f2efe6',
        stripedShirt: true,
      },
      night: {
        label: 'Night Patrol',
        shirtHex: '#36756e',
        shirtAccentHex: '#265752',
        collarHex: '#ece6d8',
        bottomHex: '#292f38',
        sockHex: '#e6e4de',
        shoeHex: '#d9624c',
        soleHex: '#ebe7dc',
      },
      finale: {
        label: 'Sunrise Jacket',
        shirtHex: '#e39c44',
        shirtAccentHex: '#c47c2b',
        collarHex: '#fcf7ec',
        bottomHex: '#2f3845',
        sockHex: '#f5f3ec',
        shoeHex: '#3c7a72',
        soleHex: '#f2eee4',
      },
    },
  },
};

export const CHARACTER_ID_LIST: string[] = Object.keys(CHARACTER_CONFIGS);

export function getCharacterConfig(id: string): CharacterConfig {
  return CHARACTER_CONFIGS[id] ?? CHARACTER_CONFIGS.player;
}
