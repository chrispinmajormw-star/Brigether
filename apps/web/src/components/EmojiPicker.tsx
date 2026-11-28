'use client';
import { useState } from 'react';

const packs = [
  { id: 'smileys', icon: '😀', label: 'Smileys', emojis: ['😀','😃','😄','😁','😆','😅','😂','🤣','😊','😇','🙂','😉','😍','🥰','😘','😋','😎','🤩','🥳','🤔','😐','😴','😢','😭','😮','😱','😡','🤗','🙄','😬'] },
  { id: 'gestures', icon: '👍', label: 'Gestures', emojis: ['👍','👎','👏','🙌','🙏','🤝','👋','✋','🤚','✌️','🤞','🤟','👌','💪','🫶','☝️','👆','👇','👉','👈','✊','👊','🫡','🤙'] },
  { id: 'hearts', icon: '❤️', label: 'Hearts', emojis: ['❤️','🧡','💛','💚','💙','💜','🖤','🤍','🤎','💔','❤️‍🔥','💖','💗','💓','💞','💕','💯','✨','⭐','🌟','🔥','💥','✅','❌'] },
  { id: 'fun', icon: '🎉', label: 'Fun', emojis: ['🎉','🎊','🥂','🎂','🎁','🏆','🎯','🚀','💡','📌','📎','📊','📅','⏰','☕','🍕','🌍','🌱','☀️','🌈','🎵','🎶','🐘','🦁'] },
];

export function EmojiPicker({ onPick }: { onPick: (emoji: string) => void }) {
  const [tab, setTab] = useState(packs[0].id);
  const pack = packs.find((p) => p.id === tab) ?? packs[0];

  return (
    <div className="p-2 bg-white" role="group" aria-label="Emoji pack">
      <div role="tablist" className="flex gap-1 mb-2">
        {packs.map((p) => (
          <button key={p.id} type="button" role="tab" aria-selected={tab === p.id} aria-label={p.label} title={p.label}
            onClick={() => setTab(p.id)}
            className={`flex-1 h-9 rounded-xl text-lg transition ${tab === p.id ? 'bg-ink/10' : 'hover:bg-sand'}`}>
            {p.icon}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-8 gap-0.5 max-h-32 overflow-y-auto">
        {pack.emojis.map((e) => (
          <button key={e} type="button" onClick={() => onPick(e)} aria-label={`Add ${e}`}
            className="h-9 rounded-lg text-xl hover:bg-sand transition">
            {e}
          </button>
        ))}
      </div>
    </div>
  );
}