/* Stage C review assets. Mobile crops and provisional desktop assets are independent.
   Only explicitly approved assignments are listed until the complete November 9
   mapping is supplied. Never infer membership from a legacy silo or a label. */
window.LitenWorldAssets = Object.freeze({
  mappingComplete: false,
  mobileMedia: '(max-width: 600px)',
  worlds: [
    { id: 'ages-past', label: 'Ages Past' },
    { id: 'elemental', label: 'Elemental' },
    { id: 'artists-studio', label: 'Artists Studio' },
    { id: 'toys', label: 'Toys' }
  ],
  series: {
    portraits: {
      label: 'Portraits',
      worlds: {
        'ages-past': { effectId: 'victorian', mobile: { src: '/simplified/assets/worlds/mobile/portraits_worlds_ages.jpg', position: 'center' }, desktop: { src: '/previews/effects/victorian/man@2x.jpg', finalFilename: 'portraits-ages-past.jpg', position: 'center 20%', provisional: true } },
        elemental: { effectId: 'bronze', mobile: { src: '/simplified/assets/worlds/mobile/portraits_worlds_materials.jpg', position: 'center' }, desktop: { src: '/previews/effects/bronze/man@2x.jpg', finalFilename: 'portraits-elemental.jpg', position: 'center 20%', provisional: true } },
        'artists-studio': { effectId: 'impressionist', mobile: { src: '/simplified/assets/worlds/mobile/portraits_worlds_artists.jpg', position: 'center' }, desktop: { src: '/previews/effects/impressionist/man@2x.jpg', finalFilename: 'portraits-artists-studio.jpg', position: 'center 20%', provisional: true } },
        toys: { effectId: 'action_figure', mobile: { src: '/simplified/assets/worlds/mobile/portraits_worlds_toys.jpg', position: 'center' }, desktop: { src: '/previews/effects/action_figure/man@2x.jpg', finalFilename: 'portraits-toys.jpg', position: 'center top', provisional: true } }
      },
      assignments: {
        elizabethan: 'ages-past', renaissance: 'ages-past', deco_twenties: 'ages-past', victorian: 'ages-past', samurai: 'ages-past', wild_west: 'ages-past', persian_court: 'ages-past', daguerreotype: 'ages-past',
        fabulous_fifties_man: 'ages-past', disco_king: 'ages-past', union_soldier: 'ages-past', egyptian_pharaoh: 'ages-past', roman_general: 'ages-past', viking_warrior: 'ages-past', wwii_soldier: 'ages-past',
        bronze: 'elemental', impressionist: 'artists-studio', action_figure: 'toys', plushy: 'toys'
      }
    },
    pets: {
      label: 'Pets',
      worlds: {
        'ages-past': { effectId: 'samurai', mobile: { src: '/simplified/assets/worlds/mobile/worlds_pets_ages.jpg', position: 'center' }, desktop: { src: '/previews/pets/pets_samurai.jpg', finalFilename: 'pets-ages-past.jpg', position: 'center 20%', provisional: true } },
        elemental: { effectId: 'stone', mobile: { src: '/simplified/assets/worlds/mobile/worlds_pets_materials.jpg', position: 'center' }, desktop: { src: '/previews/pets/pets_stone.jpg', finalFilename: 'pets-elemental.jpg', position: 'center 20%', provisional: true } },
        'artists-studio': { effectId: 'mosaic_portrait', mobile: { src: '/simplified/assets/worlds/mobile/worlds_pets_artists.jpg', position: 'center' }, desktop: { src: '/previews/pets/pets_mosaic_portrait.jpg', finalFilename: 'pets-artists-studio.jpg', position: 'center 20%', provisional: true } },
        toys: { effectId: 'plushy', mobile: { src: '/simplified/assets/worlds/mobile/worlds_pets_toys.jpg', position: 'center' }, desktop: { src: '/previews/pets/pets_plushy.jpg', finalFilename: 'pets-toys.jpg', position: 'center 20%', provisional: true } }
      },
      assignments: { samurai: 'ages-past', victorian: 'ages-past', elizabethan: 'ages-past', persian_court: 'ages-past', deco_twenties: 'ages-past', art_deco: 'artists-studio', mosaic_portrait: 'artists-studio', stone: 'elemental', plushy: 'toys' }
    },
    groups: {
      label: 'Groups',
      worlds: {
        elemental: { effectId: 'driftwood_resin', mobile: { src: '/simplified/assets/worlds/mobile/worlds_groups_materials.jpg', position: 'center' }, desktop: { src: '/previews/groups/groups_driftwood_resin.jpg', finalFilename: 'groups-elemental.jpg', position: 'center 18%', provisional: true } },
        'artists-studio': { effectId: 'art_deco', mobile: { src: '/simplified/assets/worlds/mobile/worlds_groups_artists.jpg', position: 'center' }, desktop: { src: '/previews/groups/groups_art_deco.jpg', finalFilename: 'groups-artists-studio.jpg', position: 'center 18%', provisional: true } },
        toys: { effectId: 'designer_vinyl', mobile: { src: '/simplified/assets/worlds/mobile/worlds_groups_toys.jpg', position: 'center' }, desktop: { src: '/previews/groups/groups_designer_vinyl.jpg', finalFilename: 'groups-toys.jpg', position: 'center 18%', provisional: true } }
      },
      assignments: { driftwood_resin: 'elemental', art_deco: 'artists-studio', designer_vinyl: 'toys', plushy: 'toys' }
    }
  }
});
