export const synth = window.speechSynthesis;

// Ask early: the list loads late, and the first line should get its voice.
synth?.getVoices();

/** Say a line in US English with the voice and speed chosen in Settings. */
export function say(text: string, voice = "", rate = 1, after = false) {
  if (!synth) return;
  // `after` waits its turn instead of cutting off what is playing.
  if (!after) synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "en-US";
  const voices = synth.getVoices();
  u.voice =
    voices.find((v) => v.name === voice) ||
    voices.find((v) => v.localService && v.lang === "en-US") ||
    null;
  u.rate = rate;
  synth.speak(u);
}
