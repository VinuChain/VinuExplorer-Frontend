import React from 'react';

// The real widget calls Google with a fake site key and can show an init-error alert, which races the screenshot.
// Rendering nothing is faithful: the widget is size="invisible" and global CSS hides its badge.
const ReCaptcha = React.forwardRef(() => null);

ReCaptcha.displayName = 'ReCaptchaMock';

export default ReCaptcha;
