/* ============================================================
   PORTFOLIO CONTENT — edit here.
   Every field marked optional is shown only when it exists:
   the site never invents process images or 3D models.
   ============================================================ */

export const asset = (p: string) => `${import.meta.env.BASE_URL}media/${p}`;

export type Stage = {
  /** pipeline step shown in the breakdown */
  key: 'concept' | 'sculpt' | 'retopo' | 'uvs' | 'texturing' | 'render' | 'simulation';
  label: string;
  tool: string;
  /** what I did in this step — keep it factual */
  note: string;
  /** optional screenshots for this step (put files in public/media) */
  images?: string[];
};

export type Project = {
  id: string;
  title: string;
  category: 'Characters & Creatures' | '3D Assets & Props' | 'Simulation & FX';
  year?: string;
  status?: string;
  cover: string;
  /** short muted loop used on cards and in the showreel */
  loop?: string;
  /** longer turntable / showcase video for the project page */
  video?: string;
  tallVideo?: boolean;
  renders: string[];
  tools: string[];
  /** character concept / lore, as written by me */
  concept: string[];
  /** honest scope of my contribution */
  contribution: string;
  stages: Stage[];
  /** optional before/after (clay vs final) */
  compare?: { before: string; after: string; labels?: [string, string] };
  /** optional interactive model (GLB, Draco/Meshopt/KTX2 supported) */
  model?: { src: string; poster?: string };
};

const STD_TOOLS = ['ZBrush', 'Maya', 'Substance Painter', 'Substance 3D Stager'];

const stdStages = (subject: string): Stage[] => [
  { key: 'sculpt', label: 'Sculpting', tool: 'ZBrush', note: `High-poly sculpt of the ${subject}: forms, anatomy and surface detail.` },
  { key: 'retopo', label: 'Retopology', tool: 'Maya', note: 'Clean low-poly mesh built over the sculpt for baking and real-time use.' },
  { key: 'uvs', label: 'UVs', tool: 'Maya', note: 'UV layout and seams placed for texturing and baking.' },
  { key: 'texturing', label: 'Texturing', tool: 'Substance Painter', note: 'High-to-low bake and PBR texturing.' },
  { key: 'render', label: 'Rendering', tool: 'Substance 3D Stager', note: 'Lighting, turntable and final renders.' },
];

export const PROJECTS: Project[] = [
  {
    id: 'vorkthaal',
    title: "Vor'Kthaal",
    category: 'Characters & Creatures',
    year: '2025',
    cover: 'vorkthaal-side.jpg',
    loop: 'vorkthaal-loop.mp4',
    video: 'vorkthaal-loop.mp4',
    renders: ['vorkthaal-side.jpg', 'vorkthaal-front.jpg', 'vorkthaal-side2.jpg'],
    tools: STD_TOOLS,
    concept: [
      "Deep beneath a forgotten world, where the ground pulses and the air burns with venom, Vor'Kthaal crawls in silence.",
      'Once humanoid, it was corrupted by the core of an ancient meteorite carrying a cosmic plague known as The Crimson Oblivion. What remains is a hybrid of grotesque muscle and a bloated, rotting shell — and a face that still clings to a memory of sentience.',
    ],
    contribution: 'Personal project. Concept, sculpting, retopology, UVs, texturing and rendering by me.',
    stages: stdStages('creature'),
  },
  {
    id: 'eldrak',
    title: 'Eldrak, the Silent One',
    category: 'Characters & Creatures',
    year: '2025',
    cover: 'eldrak-front.jpg',
    loop: 'eldrak-loop.mp4',
    video: 'eldrak-loop.mp4',
    renders: ['eldrak-front.jpg', 'eldrak-side.jpg', 'eldrak-side2.jpg'],
    tools: STD_TOOLS,
    concept: [
      'The youngest of the Urdhal, large-eared guardians of Elarion — a hidden civilization that kept the balance between nature and magic.',
      'When the Empire of Men destroyed his people, the ancient forest sheltered him and gave him one last mission: to preserve what remains. He does not speak. He does not sleep. He protects.',
    ],
    contribution: 'Personal project. Concept, sculpting, retopology, UVs, texturing and rendering by me.',
    stages: stdStages('character'),
  },
  {
    id: 'skeleton',
    title: 'Human Skeleton — Anatomy Study',
    category: 'Characters & Creatures',
    cover: 'skeleton-front.jpg',
    loop: 'skeleton-loop.mp4',
    video: 'skeleton-loop.mp4',
    tallVideo: true,
    renders: ['skeleton-front.jpg', 'skeleton-left.jpg', 'skeleton-right.jpg'],
    tools: STD_TOOLS,
    concept: [
      'A complete human skeleton sculpted bone by bone as an anatomy study.',
      'Understanding the structure underneath helps characters and creatures move and read believably.',
    ],
    contribution: 'Personal anatomy study. Sculpting, retopology, UVs, texturing and rendering by me.',
    stages: stdStages('skeleton'),
  },
  {
    id: 'musclesim',
    title: 'Muscle & Skin Simulation',
    category: 'Simulation & FX',
    year: '2026',
    status: 'In progress',
    cover: 'musclesim-muscles.jpg',
    loop: 'musclesim-loop.mp4',
    video: 'musclesim-full.mp4',
    renders: ['musclesim-skeleton.jpg', 'musclesim-muscles.jpg', 'musclesim-skin.jpg'],
    tools: ['ZBrush', 'Houdini'],
    concept: [
      'An anatomy-based character built in layers — skeleton, muscles and skin — and driven by a muscle and skin simulation in Houdini on top of an animation cycle.',
      'The goal is believable deformation: muscles that bulge, slide and jiggle under the skin as the body moves.',
    ],
    contribution: 'Personal study, work in progress. Layered sculpt in ZBrush; muscle and skin simulation set up and cached in Houdini.',
    stages: [
      { key: 'sculpt', label: 'Sculpting', tool: 'ZBrush', note: 'Skeleton, muscles and skin sculpted as separate layers.' },
      { key: 'simulation', label: 'Simulation', tool: 'Houdini', note: 'Muscle and tissue simulation driven by an animation cycle, cached to disk.' },
      { key: 'render', label: 'Rendering', tool: 'Houdini', note: 'Layer passes and flipbook / render of the simulated character.' },
    ],
  },
  {
    id: 'barrel',
    title: 'Stylized Wooden Barrel',
    category: '3D Assets & Props',
    cover: 'barrel-left.jpg',
    loop: 'barrel-loop.mp4',
    video: 'barrel-loop.mp4',
    tallVideo: true,
    renders: ['barrel-left.jpg', 'barrel-front.jpg', 'barrel-right.jpg'],
    tools: STD_TOOLS,
    concept: [
      'A stylized, game-ready prop: hand-sculpted wood planks with worn edges, forged iron bands and a small metal tap.',
      'Textured in Substance Painter with a painterly PBR look designed to sit in a fantasy tavern or dungeon environment.',
    ],
    contribution: 'Personal project. Modeling, sculpting, retopology, UVs, texturing and rendering by me.',
    stages: stdStages('prop'),
  },
];

export const CATEGORIES = ['Characters & Creatures', '3D Assets & Props', 'Simulation & FX'] as const;

export const PROFILE = {
  name: 'Alessio Coppola',
  role: 'Junior 3D Artist',
  tagline: 'Characters · Creatures · Assets',
  email: 'alessiocoppola001@gmail.com',
  location: 'Mantua, Italy',
  links: {
    linkedin: 'https://www.linkedin.com/in/alessio-coppola-265850334/',
    artstation: 'https://www.artstation.com/vireon_lab',
    instagram: 'https://www.instagram.com/vireon.lab/',
  },
  software: ['ZBrush', 'Maya', 'Substance Painter', 'Substance 3D Stager', 'Houdini', 'Blender', 'Unreal Engine 5'],
  skills: ['Digital sculpting', 'Human & creature anatomy', 'Retopology & UVs', 'Baking & PBR texturing', 'Character design & lore', 'Game-ready assets'],
  interests: ['Technical art', 'Unreal Engine', 'Digital art', 'Simulation (Houdini)', 'Environments — next step'],
  background: ['High School in IT & Telecommunications', 'English C2 · ESOL International', 'Freelance since 2020'],
  goatcounter: 'alecop',
};

/** Hero 3D model. Leave src empty until the final GLB exists:
 *  the hero then shows a clearly labelled placeholder. */
export const HERO_MODEL: { src: string; label: string } = {
  src: '',
  label: "Vor'Kthaal",
};
