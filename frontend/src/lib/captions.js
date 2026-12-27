export const trackKey = (track) => `${track.auto ? 'auto' : 'manual'}:${track.lang}`

// English if there is any, preferring a person's captions to generated ones.
export function defaultTrack(tracks) {
  const english = (t) => /^en(\b|-)/.test(t.lang)
  const pick = tracks.find((t) => !t.auto && english(t))
    || tracks.find((t) => t.lang === 'en-orig')
    || tracks.find(english)
    || tracks[0]
  return pick ? trackKey(pick) : ''
}
