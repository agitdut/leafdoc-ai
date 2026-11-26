/**
 * Sample gallery — 4 real leaf photos, freely licensed.
 * Attribution is shown in the gallery and About section (required for
 * CC BY 2.0 and CC BY-SA 3.0; CC0 / public domain credited as courtesy).
 * Full source details: public/samples/SOURCES.md
 */

export interface SamplePhoto {
  id: string;
  file: string; // under /samples/
  title: string;
  caption: string;
  author: string;
  license: string;
  licenseUrl: string;
  sourceUrl: string;
  attributionRequired: boolean;
}

export const SAMPLE_PHOTOS: SamplePhoto[] = [
  {
    id: 'healthy-tomato',
    file: 'healthy-tomato.jpg',
    title: 'Healthy tomato leaf',
    caption: 'Fresh, green compound tomato leaf — no spots, mosaic, or curling.',
    author: 'Vancour',
    license: 'CC BY 2.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/2.0/',
    sourceUrl: 'https://www.flickr.com/photos/8893609@N07/6145997157',
    attributionRequired: true,
  },
  {
    id: 'tomato-late-blight',
    file: 'tomato-late-blight.jpg',
    title: 'Tomato late blight',
    caption: 'Large necrotic lesions with white sporulation edges — Phytophthora infestans.',
    author: 'Scot Nelson',
    license: 'CC0 1.0',
    licenseUrl: 'http://creativecommons.org/publicdomain/zero/1.0/',
    sourceUrl:
      'https://commons.wikimedia.org/wiki/File:Tomato_late_blight_leaf_sporulating_lesions_1_(5816170621).jpg',
    attributionRequired: false,
  },
  {
    id: 'rice-blast',
    file: 'rice-blast.jpg',
    title: 'Rice blast',
    caption: 'Classic spindle-shaped blast lesion: grey-white centre, dark brown edge.',
    author: 'Wikimedia Commons (public domain)',
    license: 'Public domain',
    licenseUrl: 'https://commons.wikimedia.org/wiki/File:Rice_blast_Magnaporthe_grisea.jpg',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Rice_blast_Magnaporthe_grisea.jpg',
    attributionRequired: false,
  },
  {
    id: 'chili-leaf-curl',
    file: 'chili-leaf-curl.jpg',
    title: 'Chili leaf curl (yellow leaf curl virus)',
    caption: 'Yellowing, curled and crinkled young chili leaves — Klaten, Indonesia.',
    author: 'Kembangraps',
    license: 'CC BY-SA 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Kuning_cabai.JPG',
    attributionRequired: true,
  },
];
