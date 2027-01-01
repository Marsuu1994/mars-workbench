// Spec: design/specs/auth.md
import {describe, expect, it} from 'vitest';
import {page} from 'vitest/browser';
import {renderPage} from '../../../../test/component/renderPage';
import {LoginScreen} from './LoginScreen';

const topOf = (element: Element) => element.getBoundingClientRect().top;

describe('LoginScreen', () => {
  it('auth:SIGN-1 shows the mark, the name, the tagline, the button and the terms, from top to bottom', async () => {
    const {container} = await renderPage(
      <LoginScreen hasSignInFailed={false} onGoogleSignIn={() => {}} />,
    );

    const parts = [
      container.querySelector('svg')!,
      page.getByRole('heading', {name: 'Mars Workbench'}).element(),
      page.getByText('Plan. Focus. Ship.').element(),
      page.getByRole('button', {name: 'Sign in with Google'}).element(),
      page.getByText('By signing in you agree to our terms of use.').element(),
    ];
    const tops = parts.map(topOf);
    expect(tops).toEqual([...tops].sort((first, second) => first - second));
    expect(new Set(tops).size).toBe(parts.length);
  });
});
