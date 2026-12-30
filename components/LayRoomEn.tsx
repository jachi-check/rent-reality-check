import { depthLineEn, feetEn, keepEn, linkEn, metresEn, money as won, overMineEn, shortEn, sizeEn } from "../lib/en.ts";
import { byTouch, LayRoom, type LayProps, type LayWords } from "./LayRoom.tsx";

/** 폭 320px에서도 이름이 한 줄에 들어가게 단추에서만 "-dong"을 뺀다 */
const bare = (name: string) => name.replace(/-dong$/, "");

const EN: LayWords = {
  troubles: {
    inApp: "The camera may not work inside apps like Instagram or KakaoTalk. Open this page in Safari or Chrome.",
    insecure: "The camera only works when the page address starts with https.",
    denied: "The camera is not allowed, so your room cannot be measured. Allow the camera for this site in your browser settings.",
    none: "No camera was found. If another app is using it, close that app and try again.",
    tiltDenied: "The tilt sensor is not allowed, so your room cannot be measured. Close the browser completely and open it again, or allow motion sensors for this site in its settings.",
    noTilt: "This device does not report how it is tilted, so it cannot measure a room.",
  },
  drawn: {
    bed: "bed", desk: "desk", ends: (name, cut) => `${name} ${cut ? "goes farther" : "ends here"}`, wall: (away) => `my wall ${metresEn(away)}`,
    strip: ({ name, area }, { deposit, rent }) => [`${name} room, ${sizeEn(area)}`, `${won(deposit)} deposit, ${won(rent)} a month`, `Rent Reality Check  ${location.host}/en`],
  },
  short: shortEn,
  open: "Compare with the room I’m in", openAgain: "Measure my room again", title: "Measure the room I’m in", close: "Close", upright: "Hold the phone upright",
  measuring: "Measuring", measuringView: "The camera view for measuring the room", undo: "Undo",
  rooms: "Room to show", roomSize: ({ name, area }) => <>{bare(name)}<span className="lay-size"> {area}{"\u00a0"}m²</span></>,
  laidView: (name) => `The ${name} room laid over the floor in the camera view`,
  drawnView: (name) => `The ${name} room seen from eye level.${byTouch() ? "" : " Use the arrow keys to look around."}`,

  how: { alt: "Stand in the middle of the room, point at the floor line and the ceiling line of the front wall, then turn all the way around on the spot", floor: "floor", ceiling: "ceiling", turn: "full turn" },
  ready: "How big is the room you’re in?",
  readyMore: "Stand near the middle of the room and hold the phone at eye level. Put the yellow line on each line below and tap. Turn right on the spot for each new wall.",
  order: ["Front wall: floor line", "Same wall: ceiling line", "Other 3 walls: ceiling line"],
  camera: "Turn on the camera", cameraOpening: "Turning on the camera", cameraAgain: "Try the camera again", noCamera: () => "See a drawn room instead",
  privacy: "What the camera sees is not saved or sent. A photo leaves this device only if you send one yourself at the end.",

  aim: {
    floor: "Put this on the floor line", ceiling: "Put this on the ceiling line", down: "Tilt down", up: "Tilt up", left: "Turn left a little", right: "Turn right",
    wall: (away) => `${metresEn(away)} to the wall`, lost: "Find the ceiling line", stuck: "Stuck? Hold at eye level, tap Undo",
  },
  steps: [
    ["1/5 Front wall: floor line", "Stand near the middle of the room with the phone at eye level. Put the yellow line where the front wall meets the floor. If a bed is in the way, use any part of that wall where you can see the floor."],
    ["2/5 Same wall: ceiling line", "Keep the phone at eye level and only tilt it up. If a wardrobe is in the way, use the ceiling line next to it."],
    ["3/5 Turn right: ceiling line", "Turn right on the spot until you face the next wall. If a wardrobe is in the way, use the ceiling line next to it."],
    ["4/5 Turn again: ceiling line", "Turn right on the spot once more, to the next wall. If a wardrobe is in the way, use the ceiling line next to it."],
    ["5/5 Last wall: ceiling line", "Turn right on the spot one last time. If a wardrobe is in the way, use the ceiling line next to it."],
  ],
  missed: ["The lines did not match up", "Start again from the floor line of the front wall."],
  markFloor: "It’s on the floor line", markCeiling: "It’s on the ceiling line", restart: "Start over", again: "Measure again",

  result: ({ depth, width }, floor, { name, area }) => [
    keepEn(`Your room: ${sizeEn(floor)}`),
    keepEn(`About ${metresEn(depth)} × ${metresEn(width)}, or ${feetEn(depth)} × ${feetEn(width)}. For your deposit and rent, a typical ${name} room is ${sizeEn(area)}, kitchen and bathroom included.`),
  ],
  tall: (high) => keepEn(`Held at eye level? Then your ceiling is higher than ${metresEn(high)}.`), recount: (taller) => keepEn(`Use a ${metresEn(taller)} ceiling instead`),
  lay: (name) => `See the ${bare(name)} room here`,
  highFold: (high) => keepEn(`Ceiling set to ${metresEn(high)}. Change it`), high: (high) => `Ceiling height in m (${feetEn(high)})`,
  highNotes: [
    "With a higher ceiling your room is larger than this says, and with a lower one it is smaller. The room is counted as a rectangle, so if a bathroom juts into it, the real size is smaller.",
    "If you moved your feet, or used a line that is not the ceiling, such as the top of a wardrobe, measure again.",
  ],
  laid: ({ name, area }, floor) => [
    keepEn(overMineEn(name, area, floor)),
    keepEn(`Turn to see each wall. This is a typical ${name} room, ${area} m² with its kitchen and bathroom, in the shape of yours. If it looks crooked, face a wall and tap.`),
  ],
  use: "See my room in the drawing", send: "Send a photo", failed: "This browser could not make the picture.", back: "Back to the camera",
  link: linkEn,
  photo: ({ name, area }) => ({ file: `${name} room over mine.png`, text: `This is a ${sizeEn(area)} room from ${name}, Seoul, laid over my own room. Measure yours too.` }),
  sent: ({ src, text, copied }) => <>
    <p>{copied ? "The message and the link are copied." : "Press and hold the message below to copy it."} To save the picture, press and hold it or right-click it. The link holds the deposit and the rent.</p>
    {!copied && <textarea className="message" readOnly aria-label="Message to send" rows={4} value={text} onFocus={(e) => e.target.select()} />}
    <img src={src} alt={text.split("\n")[0]!} width={240} />
  </>,

  stood({ name, area }, other, byHand) {
    const side = Math.sqrt(area);
    return [keepEn(other ? depthLineEn(name, side, `the ${other.name} room`, Math.sqrt(other.area)) : `The ${name} room from eye level`),
      keepEn(`${sizeEn(area)} drawn as a square, ${metresEn(side)} on each side. ${byHand ? (byTouch() ? "Drag to look around." : "Drag or use the arrow keys to look around. To measure the room you’re in, open this page on a phone.") : "Hold the phone at eye level and look around."}`)];
  },
  // public/qr.svg에는 한국어 사이트 주소가 담겨 있다
  qr: null,
};

/** 영어 화면의 방 재기. 움직임과 셈은 LayRoom.tsx 그대로고 말만 바꿔 건넨다. */
export const LayRoomEn = (props: LayProps) => <LayRoom {...props} words={EN} />;
