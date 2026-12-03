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
      id: 'mocha',
      species: 'Puppy',
      category: 'Puppies',
      categoryIcon: '🐶',
      defaultName: 'Mocha',
      tagline: 'Cozy chocolate pup with big zoomies',
      accentColor: '#9a5b3c',
      badgeColor: '#f5e6dc',
      assets: {
        sleeping: './assets/pets/mocha/sleeping.svg',
        waking: './assets/pets/mocha/waking.svg',
        happy: './assets/pets/mocha/happy.svg',
        excited: './assets/pets/mocha/excited.svg',
      },
    },
    {
      id: 'pepper',
      species: 'Puppy',
      category: 'Puppies',
      categoryIcon: '🐶',
      defaultName: 'Pepper',
      tagline: 'Playful spotted pup who barks at joy',
      accentColor: '#475569',
      badgeColor: '#e2e8f0',
      assets: {
        sleeping: './assets/pets/pepper/sleeping.svg',
        waking: './assets/pets/pepper/waking.svg',
        happy: './assets/pets/pepper/happy.svg',
        excited: './assets/pets/pepper/excited.svg',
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
        sleeping: './assets/pets/mochi/sleeping.svg',
        waking: './assets/pets/mochi/waking.svg',
        happy: './assets/pets/mochi/happy.svg',
        excited: './assets/pets/mochi/excited.svg',
      },
    },
    {
      id: 'luna',
      species: 'Cat',
      category: 'Cats',
      categoryIcon: '🐱',
      defaultName: 'Luna',
      tagline: 'Cozy midnight kitty with starry eyes',
      accentColor: '#7c5cff',
      badgeColor: '#ede9fe',
      assets: {
        sleeping: './assets/pets/luna/sleeping.svg',
        waking: './assets/pets/luna/waking.svg',
        happy: './assets/pets/luna/happy.svg',
        excited: './assets/pets/luna/excited.svg',
      },
    },
    {
      id: 'clover',
      species: 'Cat',
      category: 'Cats',
      categoryIcon: '🐱',
      defaultName: 'Clover',
      tagline: 'Sweet cream-and-caramel kitty full of charm',
      accentColor: '#e85d75',
      badgeColor: '#ffe4e6',
      assets: {
        sleeping: './assets/pets/clover/sleeping.svg',
        waking: './assets/pets/clover/waking.svg',
        happy: './assets/pets/clover/happy.svg',
        excited: './assets/pets/clover/excited.svg',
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
