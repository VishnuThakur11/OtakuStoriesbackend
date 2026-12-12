import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';
import { Chapter } from '../models/Chapter.js';
import { ExplanationVideo, type VideoCategory } from '../models/ExplanationVideo.js';
import { Novel } from '../models/Novel.js';
import { User } from '../models/User.js';

interface SampleNovelSeed {
  title: string;
  subtitle: string;
  slug: string;
  synopsis: string;
  coverImageUrl: string;
  format: 'light-novel' | 'comic';
  genres: string[];
  characters: Array<{ name: string; role: string; avatarUrl?: string }>;
  chapters: Array<{
    chapterNumber: number;
    title: string;
    wordCount: number;
    content: string;
    comicPages?: string[];
  }>;
}

const SAMPLE_NOVELS: SampleNovelSeed[] = [
  {
    title: 'Lanterns Above Kurogane Station',
    subtitle: 'Volume I: The Midnight Timetable',
    slug: 'lanterns-above-kurogane-station',
    synopsis:
      'Every rainy Tuesday at 11:47 PM, a train that does not appear on any railway map stops at Platform 0. When apprentice archivist Renji Kurosawa steps aboard with a brass lantern, he discovers a moving library of forgotten stories—each passenger bound to a single unwritten chapter.',
    coverImageUrl: '/covers/kurogane-station.jpg',
    format: 'light-novel',
    genres: ['Mystery', 'Light Novel', 'Supernatural'],
    characters: [
      { name: 'Renji Kurosawa', role: 'Apprentice Archivist' },
      { name: 'Shiori Hakama', role: 'Midnight Librarian' },
      { name: 'Conductor Zero', role: 'Phantom Trainmaster' },
    ],
    chapters: [
      {
        chapterNumber: 1,
        title: 'Platform Zero in the Rain',
        wordCount: 245,
        content: `<p>The station clock clicked to eleven forty-six, and the smell of wet iron rose from the empty tracks. Renji adjusted the strap of his leather satchel and lifted the brass lantern higher against the drizzle.</p>
<p>On ordinary nights, Kurogane Station went quiet after the last commuter local pulled away toward the coast. Yet here, beyond the rusted chain marked <em>No Entry</em>, a wooden sign still swung softly in the wind: <strong>Platform 0</strong>.</p>
<blockquote>"If a train arrives without a whistle," his grandfather had written in the margin of the ledger, "do not ask where it goes. Ask whose story it is carrying."</blockquote>
<p>A pale beam of amber light cut through the fog. No rails rattled. No brakes shrieked. Instead, three lacquered carriages glided into view as silently as ink spreading across damp paper. Along the side of the lead car, gold leaf spelled out a single title: <em>The Unfinished Anthology</em>.</p>
<p>Renji exhaled a slow breath, stepped across the yellow line, and reached for the brass handrail. As the door slid open, the warm scent of cedar shelves and old paper washed out into the rain.</p>`,
      },
      {
        chapterNumber: 2,
        title: 'The Librarian of Lost Margins',
        wordCount: 230,
        content: `<p>Inside Carriage One, every window had been replaced with floor-to-ceiling bookcases. Tiny glass lamps hung from copper hooks, swaying gently with a motion Renji could barely feel.</p>
<p>Behind a narrow oak counter sat a girl in a deep-indigo hakama, trimming the deckled edge of a fresh folio with an ivory knife. Without looking up, she said, "You're late by forty seconds, Archivist."</p>
<p>"I didn't know I had an appointment," Renji replied, setting his lantern beside a stack of bound manuscripts.</p>
<p>She finally raised her eyes—amber, sharp, and amused. "Everyone who finds Platform Zero has an appointment. Some come to read what they abandoned. Others come to finish what frightened them."</p>
<p>She slid a slim, cloth-bound volume across the desk. Its cover was blank save for a silver crest of a paper crane. When Renji opened the first page, the ink was still wet—and the opening line was written in his own handwriting.</p>`,
      },
    ],
  },
  {
    title: 'Neon Shrine of Sector Nine',
    subtitle: 'Book I: Static Under Vermilion',
    slug: 'neon-shrine-of-sector-nine',
    synopsis:
      'In a rain-washed 2099 Tokyo where memories are traded as encrypted cartridges, courier Akane Tachibana delivers a sealed lacquered box to a forgotten cybernetic torii gate—only to awaken a citywide ghost protocol written in ancient calligraphy.',
    coverImageUrl: '/covers/neon-shrine.jpg',
    format: 'comic',
    genres: ['Cyberpunk', 'Sci-Fi', 'Action', 'Comics'],
    characters: [
      { name: 'Akane Tachibana', role: 'Night Courier' },
      { name: 'Kitsune-09', role: 'Shrine AI' },
      { name: 'Vex Kuroda', role: 'Sector Broker' },
    ],
    chapters: [
      {
        chapterNumber: 1,
        title: 'Rain Over Cable Alley',
        wordCount: 195,
        comicPages: ['/covers/neon-shrine.jpg', '/covers/hero-diorama.jpg'],
        content: `<p>The holographic ribs of Akane's umbrella hissed as acid drizzle struck the shield grid. Below the elevated mag-rail, Sector Nine smelled of ozone, roasted chestnuts, and wet asphalt.</p>
<p>Her wrist-display blinked with a single unverified route: <em>Deliver before midnight. Do not scan payload.</em></p>
<p>Where the neon billboards ended, a narrow flight of moss-covered stone steps climbed into darkness. At the top stood a vermilion torii gate, its wooden beams wrapped in fiber-optic braids pulsing like slow heartbeats. Paper talismans fluttered without a breeze, each printed with lines of glowing kanji.</p>
<p>"You brought the key," a synthesized voice murmured from the shrine's lantern.</p>`,
      },
    ],
  },
  {
    title: 'The Wind Clockmaker of Aethelgard',
    subtitle: 'Volume I: Brass & Cloudburst',
    slug: 'wind-clockmaker-of-aethelgard',
    synopsis:
      'High above the storm-choked sea, apprentice horologist Sora builds mechanical astrolabes that steer floating islands away from the abyss. When the Grand Pendulum begins running backward, she must chart a course into the forbidden upper sky.',
    coverImageUrl: '/covers/wind-clockmaker.jpg',
    format: 'light-novel',
    genres: ['Fantasy', 'Adventure', 'Light Novel'],
    characters: [
      { name: 'Sora Vane', role: 'Horologist' },
      { name: 'Master Kael', role: 'Astrolabe Guildmaster' },
      { name: 'Zephyr', role: 'Sky Courier' },
    ],
    chapters: [
      {
        chapterNumber: 1,
        title: 'Gears at Golden Hour',
        wordCount: 185,
        content: `<p>Late afternoon sunlight poured through the cathedral windows of the Sky Observatory, turning swirling sawdust into drifting sparks of gold. Sora balanced a hair-thin balance wheel on the tip of her tweezers and held her breath.</p>
<p>Outside, a petal from the courtyard cherry tree drifted past the bronze balcony, carried upward by the thermal currents rising off the Cloud Sea.</p>
<p>"If that escapement slips by a thousandth of a second," Master Kael called from the mezzanine, "the harbor spire tilts three degrees east before supper."</p>
<p>Sora smiled and clicked the jewel bearing home. The brass astrolabe chimed—a pure, ringing note that answered the wind itself.</p>`,
      },
    ],
  },
  {
    title: 'Crescent Moon Ink Academy',
    subtitle: 'Act I: Chronicles of the Silver Blade',
    slug: 'crescent-moon-ink-academy',
    synopsis:
      'At an isolated lakeside academy where duels are fought with living calligraphy and memory-forged blades, transfer student Rei Kazama carries a blank scroll that refuses every known incantation—until the blood moon rises.',
    coverImageUrl: '/covers/crimson-moon-academy.jpg',
    format: 'comic',
    genres: ['Dark Fantasy', 'Action', 'Comics'],
    characters: [
      { name: 'Rei Kazama', role: 'Silver Blade' },
      { name: 'Lady Kaguya', role: 'Ink Sovereign' },
      { name: 'Gen. Kuroda', role: 'Watchtower Warden' },
    ],
    chapters: [
      {
        chapterNumber: 1,
        title: 'The Seventh Watchtower',
        wordCount: 180,
        comicPages: ['/covers/crimson-moon-academy.jpg', '/covers/hero-diorama.jpg'],
        content: `<p>The crescent moon hung low above Lake Kagami, casting pale silver across the slate rooftops of the West Library Tower. Rei stood along the stone balustrade, watching ink-drawn cranes dissolve into mist over the water.</p>
<p>Behind her, the heavy cedar doors parted without a sound. Three parchment scrolls hovered in mid-air, their vermilion seals still unbroken.</p>
<p>"A blank scroll is not an empty vessel," the Headmaster had warned on her first night. "It is simply waiting for a hand steady enough to bleed onto the page."</p>
<p>Rei rested her palm on the hilt of her indigo scabbard and stepped into the moonlight.</p>`,
      },
    ],
  },
  {
    title: 'Postcards From Cicada Harbor',
    subtitle: 'Summer Edition',
    slug: 'postcards-from-cicada-harbor',
    synopsis:
      'During one quiet August on a southern coastal island, part-time postman Haruto begins receiving undelivered letters dated ten summers in the future—each describing a memory he has not yet lived.',
    coverImageUrl: '/covers/summer-cicada-post.jpg',
    format: 'light-novel',
    genres: ['Slice of Life', 'Romance', 'Mystery', 'Light Novel'],
    characters: [
      { name: 'Haruto Minato', role: 'Island Postman' },
      { name: 'Aoi Shimizu', role: 'Lighthouse Keeper' },
    ],
    chapters: [
      {
        chapterNumber: 1,
        title: 'Salt Breeze & Late August',
        wordCount: 175,
        content: `<p>Cicadas sang from the pine grove above the seawall as Haruto leaned his bicycle against the faded crimson postbox. Beyond the breakwater, the Seto Sea shimmered like hammered silver beneath towering summer clouds.</p>
<p>He unlocked the lower hatch expecting the usual bundle of ferry schedules and postcards from visiting students. Instead, a single cream envelope lay at the bottom, sealed with pale blue wax.</p>
<p>The postmark read August 24th—ten years from today. And in the upper corner, the return address belonged to the abandoned lighthouse at the end of the cape.</p>`,
      },
    ],
  },
];

/**
 * Creates or updates the configured admin user.
 */
export async function ensureAdminUser() {
  const email = env.ADMIN_EMAIL.toLowerCase();
  const existing = await User.findOne({ email });
  const passwordHash = await bcrypt.hash(env.ADMIN_PASSWORD, 12);

  if (existing) {
    existing.role = 'admin';
    existing.name = env.ADMIN_NAME;
    existing.passwordHash = passwordHash;
    await existing.save();
    return existing;
  }

  return User.create({
    name: env.ADMIN_NAME,
    email,
    passwordHash,
    role: 'admin',
    status: 'active',
  });
}

/**
 * Seeds demo accounts and the 5-volume illustrated anime light-novel catalog.
 */
export async function ensureSampleData() {
  let admin = await User.findOne({ email: env.ADMIN_EMAIL.toLowerCase() });
  if (!admin) {
    admin = await ensureAdminUser();
  }

  const watcherEmail = 'watcher@otakustory.local';
  const existingWatcher = await User.findOne({ email: watcherEmail });
  if (!existingWatcher) {
    await User.create({
      name: 'Sakura Reader',
      email: watcherEmail,
      passwordHash: await bcrypt.hash('Watcher123!', 12),
      role: 'watcher',
      status: 'active',
    });
  }

  for (const seed of SAMPLE_NOVELS) {
    const existing = await Novel.findOne({ slug: seed.slug });
    if (existing) {
      let dirty = false;
      if (existing.format !== seed.format) {
        existing.format = seed.format;
        dirty = true;
      }
      if (seed.format === 'comic' && !existing.genres.includes('Comics')) {
        existing.genres = seed.genres;
        dirty = true;
      }
      if (
        (!existing.coverImageUrl || existing.coverImageUrl.endsWith('.png')) &&
        seed.coverImageUrl
      ) {
        existing.coverImageUrl = seed.coverImageUrl;
        dirty = true;
      }
      if (!existing.characters || existing.characters.length === 0) {
        existing.characters = seed.characters;
        dirty = true;
      }
      if (dirty) await existing.save();

      for (const chSeed of seed.chapters) {
        if (chSeed.comicPages && chSeed.comicPages.length > 0) {
          await Chapter.updateOne(
            {
              novelId: existing._id,
              chapterNumber: chSeed.chapterNumber,
              $or: [{ comicPages: { $exists: false } }, { comicPages: { $size: 0 } }],
            },
            { $set: { comicPages: chSeed.comicPages } }
          );
        }
      }
      continue;
    }

    const novel = await Novel.create({
      title: seed.title,
      subtitle: seed.subtitle,
      slug: seed.slug,
      synopsis: seed.synopsis,
      coverImageUrl: seed.coverImageUrl,
      format: seed.format,
      genres: seed.genres,
      characters: seed.characters,
      status: 'published',
      authorId: admin._id,
      authorName: admin.name,
      chapterCount: seed.chapters.length,
    });

    await Chapter.insertMany(
      seed.chapters.map((ch) => ({
        novelId: novel._id,
        chapterNumber: ch.chapterNumber,
        title: ch.title,
        status: 'published',
        wordCount: ch.wordCount,
        content: ch.content,
        comicPages: ch.comicPages ?? [],
      }))
    );
  }

  const videoSeeds: Array<{
    title: string;
    slug: string;
    category: VideoCategory;
    description: string;
    videoUrl: string;
    thumbnailUrl: string;
    durationLabel: string;
    novelSlug: string;
    seriesTitle: string;
    playlistName: string;
    playlistSlug: string;
    episodeOrder: number;
  }> = [
    {
      title: 'Episode 01 Explained: The Blank Scroll Secret',
      slug: 'episode-01-explained-the-blank-scroll-secret',
      category: 'Story Recap',
      description:
        'A visual breakdown of Rei Kazama’s arrival at Crescent Moon Ink Academy, the unwritten blood-moon scroll, and hidden calligraphy sigils from Chapter 1.',
      videoUrl: '/videos/blank-scroll-explained.mp4',
      thumbnailUrl: '/covers/crimson-moon-academy.jpg',
      durationLabel: '12:40',
      novelSlug: 'crescent-moon-ink-academy',
      seriesTitle: 'Crescent Moon Ink Academy',
      playlistName: 'Crescent Moon Ink Academy Explained',
      playlistSlug: 'crescent-moon-ink-academy-explained',
      episodeOrder: 1,
    },
    {
      title: 'Kurogane Station Lore Breakdown',
      slug: 'kurogane-station-lore-breakdown',
      category: 'Character Lore',
      description:
        'Exploring Platform Zero, Midnight Librarian Shiori Hakama, and why the lacquered ghost train only stops at 11:47 PM.',
      videoUrl: '/videos/kurogane-lore.mp4',
      thumbnailUrl: '/covers/kurogane-station.jpg',
      durationLabel: '08:15',
      novelSlug: 'lanterns-above-kurogane-station',
      seriesTitle: 'Lanterns Above Kurogane Station',
      playlistName: 'Kurogane Station Mysteries',
      playlistSlug: 'kurogane-station-mysteries',
      episodeOrder: 1,
    },
    {
      title: 'Magic System & Worldbuilding Guide',
      slug: 'magic-system-worldbuilding-guide',
      category: 'Series Guide',
      description:
        'Deep dive into Aethelgard’s sky astrolabes, thermal currents, and how living ink sigils bridge the realms.',
      videoUrl: '/videos/magic-worldbuilding.mp4',
      thumbnailUrl: '/covers/wind-clockmaker.jpg',
      durationLabel: '15:20',
      novelSlug: 'wind-clockmaker-of-aethelgard',
      seriesTitle: 'The Wind Clockmaker of Aethelgard',
      playlistName: 'Worldbuilding & Power Systems',
      playlistSlug: 'worldbuilding-and-power-systems',
      episodeOrder: 1,
    },
  ];

  for (const vSeed of videoSeeds) {
    const existingVid = await ExplanationVideo.findOne({ slug: vSeed.slug });
    if (existingVid) {
      if (!existingVid.playlistName) {
        existingVid.playlistName = vSeed.playlistName;
        existingVid.playlistSlug = vSeed.playlistSlug;
        existingVid.episodeOrder = vSeed.episodeOrder;
        await existingVid.save();
      }
      continue;
    }
    const linkedNovel = await Novel.findOne({ slug: vSeed.novelSlug }).select('_id').lean();
    await ExplanationVideo.create({
      title: vSeed.title,
      slug: vSeed.slug,
      category: vSeed.category,
      description: vSeed.description,
      videoUrl: vSeed.videoUrl,
      thumbnailUrl: vSeed.thumbnailUrl,
      durationLabel: vSeed.durationLabel,
      novelId: linkedNovel?._id,
      seriesTitle: vSeed.seriesTitle,
      playlistName: vSeed.playlistName,
      playlistSlug: vSeed.playlistSlug,
      episodeOrder: vSeed.episodeOrder,
      status: 'published',
      authorId: admin._id,
      authorName: admin.name,
    });
  }
}
