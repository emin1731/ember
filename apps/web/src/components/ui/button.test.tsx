import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Button } from './button';

describe('Button', () => {
  it('renders submit buttons disabled on the server, before hydration', () => {
    expect(renderToString(<Button type="submit">Log in</Button>)).toContain('disabled=""');
    expect(renderToString(<Button>Cancel</Button>)).not.toContain('disabled=""');
  });
});
