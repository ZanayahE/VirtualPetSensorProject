/**
 * PET ASSET CONFIGURATION (Single Source of Truth)
 * ------------------------------------------------
 * How to replace the temporary art with your own drawings:
 *   1. Drop your PNG, SVG, GIF, or WebP files into `web/assets/pets/<pet-id>/`.
 *   2. Either keep the same filenames (sleeping, waking, happy, excited)
 *      OR update the file paths below.
 *
 * How to add a brand new pet (e.g. a cat, bunny, or another puppy):
 *   1. Create a folder `web/assets/pets/<new-pet-id>/` with 4 emotion images.
 *   2. Add a new object to `PET_CATALOG` below.
 *   That's it — the UI, animations, preview, and ESP32 sensor logic all update automatically!
 */

window.MyVirtualPet = window.MyVirtualPet || {};

(function (ns) {
  const EMOTION_STATES = {
    SLEEPING: 'sleeping',
    WAKING: 'waking',
    HAPPY: 'happy',
    EXCITED: 'excited',
  };

  const EMOTION_META = {
    sleeping: {
      id: 'sleeping',
      label: 'Sleeping',
      hearts: 1,
      ledLabel: 'Blue LED',
      ledColor: '#4f86ff',
      buzzerLabel: 'Quiet',
      messages: [
        'Shh... dreaming about treats.',
        'Snoozing peacefully. Come closer to say hi!',
        'Zzz... waiting for a friend.',
      ],
      leavingMessage: 'Aw, bye for now... curling back up for a nap.',
      speciesCopy: {
        Cat: {
          messages: [
            'Purring softly... dreaming of tuna.',
            'Curled in a cozy loaf. Come closer to say hi!',
            'Zzz... catnap in progress.',
          ],
          leavingMessage: 'Aw, bye for now... curling back into a cozy loaf.',
        },
        Unicorn: {
          messages: [
            'Floating on a starlight cloud... zzz.',
            'Horn glowing softly in dreamland.',
            'Dreaming of pastel rainbows...',
          ],
          leavingMessage: 'Drifting back onto a dreamy cloud...',
        },
      },
    },
    waking: {
      id: 'waking',
      label: 'Awake',
      hearts: 2,
      ledLabel: 'Green LED',
      ledColor: '#34d399',
      buzzerLabel: 'Quiet',
      messages: [
        'Ooh? Who is there?!',
        'Ears perked up — someone is coming!',
        'Stretching awake to greet you!',
      ],
      leavingMessage: 'Hey, where are you going?',
      speciesCopy: {
        Cat: {
          messages: [
            'Mrrp? Who is there?!',
            'Pointy ears perked up — someone is coming!',
            'Big stretch... waking up to say hi!',
          ],
          leavingMessage: 'Hey, where are you going, human?',
        },
        Unicorn: {
          messages: [
            'Ooh! My horn is shimmering — someone is near!',
            'Waking from a stardust nap to greet you!',
            'Ears perking up — magic is in the air!',
          ],
          leavingMessage: 'Wait, taking your magic away so soon?',
        },
      },
    },
    happy: {
      id: 'happy',
      label: 'Happy',
      hearts: 4,
      ledLabel: 'Green LED Flashing',
      ledColor: '#22c55e',
      buzzerLabel: 'Gentle Happy Chirp',
      messages: [
        'Tail wagging! So glad you came over!',
        'Happy little chirps! Come even closer!',
        'Best day ever — pets please!',
      ],
      leavingMessage: 'Wait, come back! I still want to play!',
      speciesCopy: {
        Cat: {
          buzzerLabel: 'Gentle Happy Purr',
          messages: [
            'Purring loudly! So glad you came over!',
            'Head bonks and happy purrs! Come even closer!',
            'Best day ever — chin scratches please!',
          ],
          leavingMessage: 'Wait, come back! I still want chin scratches!',
        },
        Unicorn: {
          buzzerLabel: 'Magical Shimmer',
          messages: [
            'Prancing on rainbows! So happy you came closer!',
            'Sparkles everywhere — step a little closer!',
            'Rainbow tail swishing with pure magic!',
          ],
          leavingMessage: 'Come back soon for more sparkles!',
        },
      },
    },
    excited: {
      id: 'excited',
      label: 'Super Excited',
      hearts: 5,
      ledLabel: 'Green LED Rapid Flash',
      ledColor: '#10b981',
      buzzerLabel: 'Happy Bark!',
      messages: [
        'ARF ARF!! Peak happiness unlocked!!',
        'Jumping for joy — you are right here!!',
        'Maximum tail wagging overdrive!!',
      ],
      leavingMessage: 'Don’t go too far!',
      speciesCopy: {
        Cat: {
          buzzerLabel: 'Happy Meow!',
          messages: [
            'MEOW MEOW!! Peak happiness unlocked!!',
            'Zoomies activated — you are right here!!',
            'Maximum purring overdrive!!',
          ],
          leavingMessage: 'Mrow! Don’t go too far!',
        },
        Unicorn: {
          buzzerLabel: 'Sparkle Chime!',
          messages: [
            'RAINBOW MAGIC OVERDRIVE!! Peak sparkle unlocked!!',
            'Leaping through stardust — you are right here!!',
            'Maximum unicorn magic activated!! ✨🌈',
          ],
          leavingMessage: 'Keep shining! Don’t wander far!',
        },
      },
    },
  };

  const PET_CATALOG = [
    {
      id: 'peanut',
      species: 'Puppy',
      category: 'Puppies',
      categoryIcon: '🐶',
      defaultName: 'Peanut',
      tagline: 'Hand-drawn floppy-eared pup full of love',
      accentColor: '#d99b66',
      badgeColor: '#fef3c7',
      assets: {
        sleeping: './assets/pets/peanut/sleeping.png',
        waking: './assets/pets/peanut/waking.png',
        happy: './assets/pets/peanut/happy.png',
        excited: './assets/pets/peanut/excited.png',
      },
    },
    {
      id: 'biscuit',
      species: 'Puppy',
      category: 'Puppies',
      categoryIcon: '🐶',
      defaultName: 'Biscuit',
      tagline: 'Fluffy cream poodle pup who loves cuddles',
      accentColor: '#d4a373',
      badgeColor: '#fef3c7',
      // Map each emotional state to its artwork file
      assets: {
        sleeping: './assets/pets/biscuit/sleeping.png',
        waking: './assets/pets/biscuit/waking.png',
        happy: './assets/pets/biscuit/happy.png',
        excited: './assets/pets/biscuit/excited.png',
      },
    },
    {
      id: 'pepper',
      species: 'Puppy',
      category: 'Puppies',
      categoryIcon: '🐶',
      defaultName: 'Pepper',
      tagline: 'Playful spotted Dalmatian pup full of joy',
      accentColor: '#475569',
      badgeColor: '#e2e8f0',
      assets: {
        sleeping: './assets/pets/pepper/sleeping.png',
        waking: './assets/pets/pepper/waking.png',
        happy: './assets/pets/pepper/happy.png',
        excited: './assets/pets/pepper/excited.png',
      },
    },
    {
      id: 'mochi',
      species: 'Cat',
      category: 'Cats',
      categoryIcon: '🐱',
      defaultName: 'Mochi',
      tagline: 'Warm ginger tabby who purrs super loud',
      accentColor: '#ea8c38',
      badgeColor: '#ffedd5',
      assets: {
        sleeping: './assets/pets/mochi/sleeping.png',
        waking: './assets/pets/mochi/waking.png',
        happy: './assets/pets/mochi/happy.png',
        excited: './assets/pets/mochi/excited.png',
      },
    },
    {
      id: 'luna',
      species: 'Cat',
      category: 'Cats',
      categoryIcon: '🐱',
      defaultName: 'Luna',
      tagline: 'Sleek midnight kitty with big shiny eyes',
      accentColor: '#475569',
      badgeColor: '#e2e8f0',
      assets: {
        sleeping: './assets/pets/luna/sleeping.png',
        waking: './assets/pets/luna/waking.png',
        happy: './assets/pets/luna/happy.png',
        excited: './assets/pets/luna/excited.png',
      },
    },
    {
      id: 'clover',
      species: 'Cat',
      category: 'Cats',
      categoryIcon: '🐱',
      defaultName: 'Clover',
      tagline: 'Sweet cozy sphynx kitty full of charm',
      accentColor: '#a8998c',
      badgeColor: '#f5f0eb',
      assets: {
        sleeping: './assets/pets/clover/sleeping.png',
        waking: './assets/pets/clover/waking.png',
        happy: './assets/pets/clover/happy.png',
        excited: './assets/pets/clover/excited.png',
      },
    },
    {
      id: 'starlight',
      species: 'Unicorn',
      category: 'Secret Mythical Pet',
      categoryIcon: '🦄',
      unlockAtTreats: 10,
      defaultName: 'Starlight',
      tagline: 'Magical rainbow unicorn unlocked at 10 treats!',
      accentColor: '#a855f7',
      badgeColor: '#f3e8ff',
      assets: {
        sleeping: './assets/pets/starlight/sleeping.png',
        waking: './assets/pets/starlight/waking.png',
        happy: './assets/pets/starlight/happy.png',
        excited: './assets/pets/starlight/excited.png',
      },
    },
  ];

  function getPetById(id) {
    return PET_CATALOG.find((pet) => pet.id === id) || PET_CATALOG[0];
  }

  function getPetAssetUrl(petId, state) {
    const pet = getPetById(petId);
    return pet.assets[state] || pet.assets.sleeping;
  }

  const TREAT_REWARDS = {
    Puppy: [
      { emoji: '🦴', name: 'Golden Bone', reaction: 'NOM NOM!! A Golden Bone?! Best human ever!!' },
      { emoji: '🧁', name: 'Whipped Pup Cup', reaction: 'SLURP!! A Pup Cup?! Tail wagging at 1000%!!' },
      { emoji: '🍪', name: 'Peanut Butter Biscuit', reaction: 'CRUNCH!! Peanut butter is my absolute favorite!!' },
      { emoji: '🥓', name: 'Crispy Bacon Treat', reaction: 'ARF ARF!! Bacon unlocked — peak joy!!' },
    ],
    Cat: [
      { emoji: '🐟', name: 'Fresh Salmon Bite', reaction: 'PURRRR!! Fresh Salmon?! Best human ever!!' },
      { emoji: '🍤', name: 'Crunchy Shrimp Treat', reaction: 'MROW!! Fancy shrimp?! Purring at maximum volume!!' },
      { emoji: '🌿', name: 'Sparkly Catnip Star', reaction: 'MEOW!! Catnip zoomies incoming!!' },
      { emoji: '🥫', name: 'Gourmet Tuna Snack', reaction: 'NOM NOM!! Gourmet tuna — I adore you!!' },
    ],
    Unicorn: [
      { emoji: '🌈', name: 'Rainbow Sugar Cube', reaction: 'SPARKLE CRUNCH!! Rainbow sugar magic!!' },
      { emoji: '⭐', name: 'Starlight Apple', reaction: 'SHIMMER!! A golden Starlight Apple?! Magical!!' },
      { emoji: '🧁', name: 'Cloudberry Cupcake', reaction: 'YUM!! Floating on cloud nine right now!!' },
      { emoji: '💎', name: 'Crystal Berry', reaction: 'TWINKLE!! Pure enchanted sweetness!!' },
    ],
  };

  function getTreatsForSpecies(species) {
    return TREAT_REWARDS[species] || TREAT_REWARDS.Puppy;
  }

  const ACCESSORY_CATALOG = [
    { id: 'none', name: 'None', icon: '🚫', asset: null },
    { id: 'pink-bow', name: 'Pink Bow', icon: '🎀', asset: './assets/accessories/pink-bow.svg' },
    { id: 'sky-bow', name: 'Polka Bow', icon: '🩵', asset: './assets/accessories/sky-bow.svg' },
    { id: 'crown', name: 'Royal Crown', icon: '👑', asset: './assets/accessories/crown.svg' },
    { id: 'party-hat', name: 'Party Hat', icon: '🎉', asset: './assets/accessories/party-hat.svg' },
    { id: 'top-hat', name: 'Top Hat', icon: '🎩', asset: './assets/accessories/top-hat.svg' },
    { id: 'flower-crown', name: 'Flower Crown', icon: '🌸', asset: './assets/accessories/flower-crown.svg' },
    { id: 'wizard-hat', name: 'Wizard Hat', icon: '✨', asset: './assets/accessories/wizard-hat.svg' },
  ];

  function getAccessoryById(id) {
    return ACCESSORY_CATALOG.find((acc) => acc.id === id) || ACCESSORY_CATALOG[0];
  }

  ns.EMOTION_STATES = EMOTION_STATES;
  ns.EMOTION_META = EMOTION_META;
  ns.PET_CATALOG = PET_CATALOG;
  ns.ACCESSORY_CATALOG = ACCESSORY_CATALOG;
  ns.TREAT_REWARDS = TREAT_REWARDS;
  ns.getPetById = getPetById;
  ns.getPetAssetUrl = getPetAssetUrl;
  ns.getAccessoryById = getAccessoryById;
  ns.getTreatsForSpecies = getTreatsForSpecies;
})(window.MyVirtualPet);
