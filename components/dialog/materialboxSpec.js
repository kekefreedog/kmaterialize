describe('Materialbox:', () => {
  const fixture = `<div id="transformTest" style="transform: translate3d(1px,1px,1px)">
  <img
    class="materialboxed"
    width="650"
    src="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAUAAAAFCAYAAACNbyblAAAAHElEQVQI12P4//8/w38GIAXDIBKE0DHxgljNBAAO9TXL0Y4OHwAAAABJRU5ErkJggg==">
</div>`;

  beforeEach(() => XloadHtml(fixture));
  afterEach(() => XunloadFixtures());

  // Exercise an image whose width and height differ throughout the transition
  it('returns to the rendered thumbnail without stretching to a square', async () => {
    // Use the fixture inside its transformed ancestor
    const image = document.querySelector('#transformTest img');

    // Set an explicit landscape width
    image.width = 240;

    // Set the matching landscape height
    image.height = 135;

    // Match the rounded corners of the Media page thumbnail
    image.style.borderRadius = '16px';

    // Capture the exact inline appearance before enhancement
    const initialStyle = image.getAttribute('style');

    // Observe the completed opening
    const opening = Promise.withResolvers();

    // Observe the restored thumbnail
    const closing = Promise.withResolvers();

    // Keep the transition short while exercising both phases
    const viewer = M.Materialbox.init(image, {
      inDuration: 0,
      outDuration: 20,
      onOpenEnd: opening.resolve,
      onCloseEnd: closing.resolve
    });

    // Open from the thumbnail
    viewer.open();

    // Wait for the full-size view
    await opening.promise;

    // Start the return animation
    viewer.close();

    // Inspect the destination before removing inline styles
    expect(image.style.width).toBe('240px');

    // Require the landscape height during the animation
    expect(image.style.height).toBe('135px');

    // Wait for cleanup
    await closing.promise;

    // Preserve the original attributes
    expect(image.getAttribute('height')).toBe('135');

    // Release all temporary image styling
    expect(image.getAttribute('style')).toBe(initialStyle);
  });

  describe('Materialbox opens correctly with transformed ancestor', () => {
    it('Opens a correctly placed overlay when clicked', async () => {
      // Limit the test to this transformed fixture
      const parent = document.querySelector('#transformTest');

      // Locate the actual thumbnail
      const image = parent.querySelector('.materialboxed');

      // Let the image settle before measuring the overlay
      await image.decode();

      // Wait until the popup has restored its event listeners and styles
      const closing = Promise.withResolvers();

      // Avoid leaving a window scroll listener behind in the next test
      const viewer = M.Materialbox.init(image, {
        inDuration: 0,
        outDuration: 0,
        onCloseEnd: closing.resolve
      });

      // Exercise the real click handler
      image.click();

      // Inspect the mounted overlay before later scrolling can dismiss it
      const overlay = parent.querySelector('#materialbox-overlay');

      // Check the generated overlay
      expect(overlay).toExist('because it is generated on init');

      // Confirm it is visible in the transformed parent
      expect(overlay).toBeVisible('because materialbox was clicked');

      // Read the overlay in viewport coordinates
      const bounds = overlay.getBoundingClientRect();

      // Match the top edge
      expect(bounds.top).toEqual(0);

      // Match the left edge
      expect(bounds.left).toEqual(0);

      // Cover the viewport width
      expect(bounds.width).toEqual(window.innerWidth);

      // Cover the viewport height
      expect(bounds.height).toEqual(window.innerHeight);

      // Release the active overlay
      viewer.close();

      // Wait for teardown before loading the next fixture
      await closing.promise;
    });
  });
});
