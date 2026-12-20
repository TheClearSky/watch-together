/** The redesign's primitives: static ones and behaviour (popover, menu, sheet, lower third, expiry rule, hold seal, motion). */
export { Paper, OnInk, type PaperProps, type PaperBody } from './Paper';
export { Rules, Diamond, Hair, type RulesProps } from './Rules';
export { Kicker, type KickerProps } from './Kicker';
export { Title, type TitleProps, type TitleSize } from './Title';
export { Numeral, type NumeralProps, type NumeralSize } from './Numeral';
export { Stamp, type StampProps, type StampSize } from './Stamp';
export { RemoteMark, REMOTE_LABEL, type RemoteMarkProps, type RemoteMarkContext } from './RemoteMark';
export { Icon, ICON_NAMES, type IconName, type IconSize, type IconProps } from './icons';
export { Button, type ButtonProps, type ButtonVariant } from './Button';
export { Field, type FieldProps } from './Field';
export { Tabs, Tab, type TabsProps, type TabProps } from './Tabs';
export { Plate, type PlateProps } from './Plate';
export { squeezeFor, squeezeMargin } from './squeeze';
export { clampFill, progressFill, knockFill, fillPercent } from './numeralFill';
export { PLATES, plateForSeed, plateFor, seedFromId, newFaceSeed, initialOf, type Plate as StampPlate } from './stampModel';
export { cx } from './cx';

// ---- behaviour
export { Popover, type PopoverProps, type PopoverCloseReason } from './Popover';
export { popovers, createPopoverStore, usePopover, popoverAnchorProps, popoverDomId, type PopoverStore, type PopoverHandle } from './popoverStore';
export { placePopover, type Placement, type PlaceInput, type Rect, type Side, type Align } from './placement';
export { Menu, MenuItem, MenuSeparator, menuButtonKeys, type MenuProps, type MenuItemProps } from './Menu';
export { menuKey, menuButtonKey, type MenuItemInfo, type MenuKeyResult } from './menuKeys';
export { Sheet, type SheetProps, type SheetCloseReason } from './Sheet';
export { trapStep, focusablesIn } from './focusTrap';
export { LowerThird, LowerThirdZone, type LowerThirdProps } from './LowerThird';
export { ExpiryRule, useExpiryNow, type ExpiryRuleProps } from './ExpiryRule';
export { KNOCK_WINDOW_MS, expiryLeftMs, expiryFraction, isExpired, formatLeft, msToNextChange } from './expiry';
export { HoldSeal, WAX_PATH, type HoldSealProps } from './HoldSeal';
export {
  holdStep,
  holdProgress,
  createHoldMachine,
  HOLD_DEFAULTS,
  type HoldState,
  type HoldEvent,
  type HoldEffect,
  type HoldConfig,
  type HoldMachine,
} from './holdMachine';
export {
  DURATION,
  EASE,
  CEREMONY_CLASS,
  prefersReducedMotion,
  useReducedMotion,
  motionMode,
  flipInvert,
  flipTransform,
  transition,
  trigger,
  type Ceremony,
  type MotionMode,
  type TransitionOptions,
} from './motion';
