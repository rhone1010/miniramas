/* Stage C review assets. Replace src with the final crop; navigation uses world IDs.
   Only explicitly approved assignments are listed until the complete November 9
   mapping is supplied. Never infer membership from a legacy silo or a label. */
window.LitenWorldAssets = Object.freeze({
  mappingComplete: false,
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
        'ages-past': { effectId: 'victorian', src: '/previews/effects/victorian/man@2x.jpg', finalFilename: 'portraits-ages-past.jpg', position: 'center 20%' },
        elemental: { effectId: 'bronze', src: '/previews/effects/bronze/man@2x.jpg', finalFilename: 'portraits-elemental.jpg', position: 'center 20%' },
        'artists-studio': { effectId: 'impressionist', src: '/previews/effects/impressionist/man@2x.jpg', finalFilename: 'portraits-artists-studio.jpg', position: 'center 20%' },
        toys: { effectId: 'action_figure', src: '/previews/effects/action_figure/man@2x.jpg', finalFilename: 'portraits-toys.jpg', position: 'center top' }
      },
      assignments: { victorian: 'ages-past', daguerreotype: 'ages-past', bronze: 'elemental', impressionist: 'artists-studio', action_figure: 'toys', plushy: 'toys' }
    },
    pets: {
      label: 'Pets',
      worlds: {
        'ages-past': { effectId: 'samurai', src: '/previews/pets/pets_samurai.jpg', finalFilename: 'pets-ages-past.jpg', position: 'center 20%' },
        elemental: { effectId: 'stone', src: '/previews/pets/pets_stone.jpg', finalFilename: 'pets-elemental.jpg', position: 'center 20%' },
        'artists-studio': { effectId: 'mosaic_portrait', src: '/previews/pets/pets_mosaic_portrait.jpg', finalFilename: 'pets-artists-studio.jpg', position: 'center 20%' },
        toys: { effectId: 'plushy', src: '/previews/pets/pets_plushy.jpg', finalFilename: 'pets-toys.jpg', position: 'center 20%' }
      },
      assignments: { samurai: 'ages-past', victorian: 'ages-past', elizabethan: 'ages-past', persian_court: 'ages-past', deco_twenties: 'ages-past', art_deco: 'artists-studio', mosaic_portrait: 'artists-studio', stone: 'elemental', plushy: 'toys' }
    },
    groups: {
      label: 'Groups',
      worlds: {
        elemental: { effectId: 'driftwood_resin', src: '/previews/groups/groups_driftwood_resin.jpg', finalFilename: 'groups-elemental.jpg', position: 'center 18%' },
        'artists-studio': { effectId: 'art_deco', src: '/previews/groups/groups_art_deco.jpg', finalFilename: 'groups-artists-studio.jpg', position: 'center 18%' },
        toys: { effectId: 'designer_vinyl', src: '/previews/groups/groups_designer_vinyl.jpg', finalFilename: 'groups-toys.jpg', position: 'center 18%' }
      },
      assignments: { driftwood_resin: 'elemental', art_deco: 'artists-studio', designer_vinyl: 'toys', plushy: 'toys' }
    }
  }
});
