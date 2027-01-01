import { Component, input } from '@angular/core';
import {
  BUBBLE_PATH,
  DOT_PATH,
  LETTER_PATH,
  LOCKUP_VIEW_BOX,
  LOGO_COLORS,
  LOGO_NAME,
  MARK_VIEW_BOX,
  NAME_PATH,
} from './logo-shapes';

/** The brand's logo, as high as its host; the name takes the text colour. `markOnly` drops the name. */
@Component({
  selector: 'app-logo',
  host: { class: 'block h-6 shrink-0' },
  template: `
    <svg
      class="block h-full w-auto"
      role="img"
      [attr.aria-label]="name"
      [attr.viewBox]="markOnly() ? markViewBox : lockupViewBox"
    >
      <path [attr.fill]="colors.bubble" [attr.d]="bubble" />
      <path [attr.fill]="colors.letter" [attr.d]="letter" />
      <path [attr.fill]="colors.dot" [attr.d]="dot" />
      @if (!markOnly()) {
        <path fill="currentColor" [attr.d]="namePath" />
      }
    </svg>
  `,
})
export class Logo {
  readonly markOnly = input(false);

  protected readonly name = LOGO_NAME;
  protected readonly colors = LOGO_COLORS;
  protected readonly markViewBox = MARK_VIEW_BOX;
  protected readonly lockupViewBox = LOCKUP_VIEW_BOX;
  protected readonly bubble = BUBBLE_PATH;
  protected readonly letter = LETTER_PATH;
  protected readonly dot = DOT_PATH;
  protected readonly namePath = NAME_PATH;
}
