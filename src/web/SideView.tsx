import type { Body } from '../core/looks.ts';
import './side-view.css';

/**
 * The five bodies from the side, after the cars in the bay. In centimeters
 * from the rear bumper and from the ground, so up is negative.
 */
const SIDES: Record<Body, { length: number; body: string; windows: string; wheel: number; wheels: [rear: number, front: number] }> = {
  suv: {
    length: 469,
    body: 'M22-22H62A44 44 0 1 1 144-22H336A44 44 0 1 1 418-22H449C458-23 462-32 464-44C468-62 468-76 466-88C464-101 458-106 445-108C408-113 368-115 325-117C314-121 307-125 299-131L257-159C248-166 239-169 226-170C172-174 112-173 22-165L25-157L12-125C6-121 5-116 4-107L2-76C0-64 1-52 3-42C6-29 12-23 22-22Z',
    windows: 'M48-150C48-153 50-155 53-155L121-159V-121L55-123C52-123 51-124 50-127ZM130-160H218V-118L130-121ZM227-159H237C240-159 242-158 244-157L298-117L227-118Z',
    wheel: 37,
    wheels: [103, 377],
  },
  sedan: {
    length: 468,
    body: 'M21-14H71A40 40 0 1 1 141-14H344A40 40 0 1 1 414-14H449C457-15 460-22 463-34C467-48 468-58 465-68C462-76 456-80 442-83C402-91 366-95 325-98C312-100 304-104 294-110L247-132C234-139 220-142 194-143C168-143 146-140 128-134C98-124 74-113 49-104L10-102C6-102 5-101 4-97L2-66C0-54 2-42 4-34C7-20 11-15 21-14Z',
    windows: 'M66-103L121-122V-102H67ZM130-125C143-129 156-130 172-131L218-131V-99L130-102ZM227-130L234-129L292-97H227Z',
    wheel: 33,
    wheels: [106, 379],
  },
  hatchback: {
    length: 430,
    body: 'M20-14H39A40 40 0 1 1 109-14H304A40 40 0 1 1 374-14H411C419-15 422-22 425-34C430-50 430-60 427-69C424-78 418-81 406-84C368-92 330-96 290-100C276-102 268-107 258-112L214-134C202-141 190-143 164-145C120-147 82-143 37-137L38-130L21-110C14-106 11-101 8-92L3-72C1-58 1-46 4-34C6-20 10-15 20-14Z',
    windows: 'M77-106C74-106 74-108 75-110L83-127C84-129 86-130 89-131C120-134 150-134 182-132V-102ZM191-132L201-131L257-99L191-102Z',
    wheel: 33,
    wheels: [74, 339],
  },
  pickup: {
    length: 589,
    body: 'M8-129H216V-30H175.7A48 48 0 0 0 84.9-60H0V-77H7ZM224-26H452A48 48 0 1 1 542-26H570C578-27 580-36 583-48C589-68 590-88 587-102C584-116 578-122 562-124C524-127 480-128 436-129C424-130 416-134 407-141L354-180C346-187 338-190 324-191C292-193 262-193 233-190C226-190 224-188 224-182Z',
    windows: 'M237-172C237-177 239-179 244-179C272-181 300-181 331-180V-128L241-129C238-129 237-130 237-134ZM340-179L405-127H340Z',
    wheel: 41,
    wheels: [129, 497],
  },
  minivan: {
    length: 515,
    body: 'M21-16H77A42 42 0 1 1 151-16H380A42 42 0 1 1 454-16H491C500-17 504-25 508-38C514-58 515-72 511-82C508-93 501-98 487-100C452-105 420-107 386-109C374-110 366-113 356-119L278-162C264-169 252-172 234-173C168-176 100-173 24-167L28-157L16-119C9-115 7-111 6-103L3-74C1-62 1-48 4-37C7-22 11-17 21-16Z',
    windows: 'M37-112C34-112 33-114 34-117L41-152C42-155 44-157 47-157C86-161 126-162 167-162V-111ZM176-162L250-161C256-161 260-159 265-156L281-148V-109L176-111ZM290-143L352-108L290-109Z',
    wheel: 35,
    wheels: [114, 417],
  },
};

/** The longest and the tallest. Every car takes its share of that, so side by side they have their real sizes. */
const [LONGEST, TALLEST] = [589, 193];

export function SideView({ body }: { body: Body }) {
  const { length, body: outline, windows, wheel, wheels } = SIDES[body];
  return (
    <svg className="side-view" viewBox={`0 ${-TALLEST} ${length} ${TALLEST}`} style={{ width: `${(100 * length) / LONGEST}%` }} aria-hidden="true">
      <path d={outline + windows} fillRule="evenodd" />
      {wheels.map((x) => (
        <circle key={x} cx={x} cy={-wheel} r={wheel} />
      ))}
    </svg>
  );
}
