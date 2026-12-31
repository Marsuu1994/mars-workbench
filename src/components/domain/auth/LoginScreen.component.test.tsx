import {describe, expect, it} from 'vitest';
import {page} from 'vitest/browser';
import {renderPage} from '../../../../test/component/renderPage';
import {LoginScreen} from './LoginScreen';

const failure = () => page.getByText('Sign-in failed. Please try again.');

describe('LoginScreen', () => {
  it('says so after a failed sign-in, with the button to try again', async () => {
    await renderPage(<LoginScreen hasSignInFailed onGoogleSignIn={() => {}} />);

    await expect.element(failure()).toBeVisible();
    await expect
      .element(page.getByRole('button', {name: 'Sign in with Google'}))
      .toBeVisible();
  });

  it('shows no error on a first visit', async () => {
    await renderPage(
      <LoginScreen hasSignInFailed={false} onGoogleSignIn={() => {}} />,
    );

    await expect
      .element(page.getByRole('button', {name: 'Sign in with Google'}))
      .toBeVisible();
    await expect.element(failure()).not.toBeInTheDocument();
  });
});
