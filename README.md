<h1 align="center">watch-together</h1>

<p align="center">
  <strong>Movie night, from anywhere.</strong><br />
  Pick a film, send the invitation, press play. Everyone sees the same moment, straight from your computer to theirs.
  No account, no upload, no server of ours in between.
</p>

<p align="center">
  <a href="https://theclearsky.github.io/watch-together/"><img alt="Open the app" src="https://img.shields.io/badge/open%20the%20app-theclearsky.github.io-e3c46f?style=for-the-badge" /></a>
</p>

<p align="center">
  <a href="https://github.com/TheClearSky/watch-together/actions/workflows/pages.yml"><img alt="Deploy" src="https://github.com/TheClearSky/watch-together/actions/workflows/pages.yml/badge.svg" /></a>
  <a href="./LICENSE"><img alt="MIT" src="https://img.shields.io/badge/license-MIT-6b6880" /></a>
</p>

<p align="center">
  <a href="#an-evening-in-three-steps">How to use it</a> ·
  <a href="#what-it-can-do">What it can do</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#privacy">Privacy</a> ·
  <a href="#browsers">Browsers</a> ·
  <a href="#develop">Develop</a>
</p>

<p align="center">
  <img alt="The start page: a printed card that says Pick tonight's film, hosted by Meera, with the room's name at its foot; under it the buttons Pick a film, Start without a film, Watch just for me and a field to join by link; paper lanterns in a night sky behind"
       src="./docs/hero.png" width="900" />
</p>

---

## An evening in three steps

1. **Pick a film.** Your name and the room's name are filled in already; change them if you like. The room opens around
   the film, and the film waits at the beginning.
2. **Copy the invitation** and send it to your friends. They knock, you let them in.
3. **Press play.** Everyone sees the same moment.

No film at hand yet? Start the room without one, or watch something just for yourself.

<p align="center">
  <img alt="A film in a room of two, seen by Asha: the picture on top, under it the player's bar with Their stream and My own copy, and a printed band with the film's title, who is here, and an open chat with Dev"
       src="./docs/watching.png" width="900" />
</p>

## What it can do

| | |
|---|---|
| **Two ways to watch** | Friends get your film as a live stream, picture and sound. Whoever has the same file can play their own copy in full quality instead: play, pause and seek stay in step. The app recognises the file and offers it. |
| **The remote** | Whoever shows the film has the remote. Others can ask for it; you hand it over, and take it back at any time. |
| **Your own sound and subtitles** | Volume, mute and subtitles are each person's own. |
| **You decide who comes in** | People knock, and you let them in, or somebody you allowed to. You can choose who may show films, make somebody else the owner, or remove somebody. |
| **Save a copy** | Ask for the film itself: it comes directly from the other computer, checked piece by piece, into your library. |
| **Subtitles** | `.srt` and `.vtt` files beside the film or loaded by hand, and the subtitles inside MKV files with their own styles and fonts. Those inside the file are there for everyone who watches the stream, too. |
| **A library** | Open single files, or link a whole folder (to read only, or to read and write). Films go on where you stopped, and the next one in the folder follows. |
| **Invitations** | Copy the link, use your phone's share sheet, WhatsApp, Telegram, Facebook, Instagram, email or text, or show a QR code to the person on the sofa. |
| **Chat** | Beside the film, and gone when the pages are closed. |
| **Phones** | The same room on a small screen, with fullscreen when you turn the phone. |
| **Help when you ask for it** | Behind the **?** are short tours that lead you through the real buttons. They never start by themselves. |

<p align="center">
  <img alt="Two phones: the start page with the card Pick tonight's film; and a room's page with its invitation and the QR code"
       src="./docs/phones.png" width="640" />
</p>

## How it works

```
  you                                                        your friends
┌─────────────┐   who is here? (encrypted, signed)   ┌─────────────┐
│  browser A  │ ◄───────── public Nostr relays ────► │  browser B  │
│             │                                      │             │
│  your film  │                                      │             │
│     ▼       │ ════ WebRTC, directly between you ══►│    stream   │
│  <video>    │   picture · sound · play/pause/seek  │   or their  │
│             │   chat · subtitles · file copies     │   own copy  │
└─────────────┘                                      └─────────────┘
```

- **Rooms** are found through public [Nostr](https://nostr.com) relays with [Trystero](https://github.com/dmotz/trystero).
- **Everyone has a key pair**, made in the browser. Joining is a signed handshake, letting somebody in is a signed
  ticket, and the owner signs the room's state: who is in, who may show films, who has been removed.
- **Picture, sound, commands, chat and copies** go directly from browser to browser over WebRTC. The player keeps your own
  volume apart from what the room hears, and an own copy is held in step by a shared clock and very small changes of
  speed.
- **Networks that do not let two browsers meet:** knocking, chat, the remote and own copies in step then still work through
  the relays. The picture needs a direct link; if there is none, you can enter a relay (TURN) server of your own under
  **Connection**.
- **The app is a static site** on GitHub Pages. There is no backend to run, to pay for or to trust.

## Privacy

- **Films are not uploaded.** They go from your disk to your friends' browsers and nowhere else.
- **No account, no tracking, no analytics.** Your name, your stamp and your last rooms are kept in your own browser.
- **The relays** help browsers find each other. What is sent through them is encrypted with a key that comes from the
  room's name, so treat that name like a key and send it only to the people you want in.
- **Chat is not kept** anywhere but in the open pages.

## Browsers

| | Chrome, Edge | Firefox | Safari |
|---|---|---|---|
| Rooms, chat, watching a stream | yes | yes | yes |
| Open a film, play your own copy | yes | yes | yes |
| Send your film as a stream | yes | yes | only where it can capture a video |
| Link a whole folder | yes, on a computer | no | no |

Where a film cannot be sent as a stream, it can still be shown to people who have their own copy. What plays at all
depends on the browser: MP4 with H.264 everywhere, MKV in Chrome and Edge.

## Develop

```sh
npm ci
npm run dev          # http://localhost:5173/watch-together/
```

| Script | What it does |
|---|---|
| `npm run type-check` | TypeScript, strict |
| `npm run test:unit` | the unit tests: rooms, showing films, staying in step, file copies, subtitles, the pages, the tours |
| `npm run build` | type-check, production build, and a check that no two bundles import each other in a circle |
| `npm run preview` | serves the production build |

Every pull request is built by CI, and every push to `main` is deployed to GitHub Pages.

## Built with

- [easy-peer-room](https://github.com/TheClearSky/easy-peer-room) ([npm](https://www.npmjs.com/package/@theclearsky/easy-peer-room)): rooms between browsers.
- [easy-folder-management-ui](https://github.com/TheClearSky/easy-folder-management-ui) ([npm](https://www.npmjs.com/package/@theclearsky/easy-folder-management-ui)): the library, the open films, the dialogs.
- [easy-tutorial-builder](https://github.com/TheClearSky/easy-tutorial-builder) ([npm](https://www.npmjs.com/package/@theclearsky/easy-tutorial-builder)): the tours.
- [Trystero](https://github.com/dmotz/trystero), [three.js](https://threejs.org),
  [JASSUB](https://github.com/ThaUnknown/jassub) (styled subtitles), [React](https://react.dev),
  [Vite](https://vite.dev), [Tailwind CSS](https://tailwindcss.com), [zod](https://zod.dev) and
  [uqr](https://github.com/unjs/uqr).

Third-party licences ship with the site: [THIRD_PARTY_LICENSES.txt](https://theclearsky.github.io/watch-together/THIRD_PARTY_LICENSES.txt)
(generated from each package's own files) and [THIRD_PARTY_NOTICES.txt](./public/THIRD_PARTY_NOTICES.txt) (the subtitle
renderer's native components).

## License

MIT, see [LICENSE](./LICENSE).
