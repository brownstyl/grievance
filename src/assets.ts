import { Asset } from 'expo-asset';

/**
 * Bundled photographs. Resolved to a URI at runtime so the same code path works
 * on a phone, a laptop and an exported web build.
 */
export const dandelionPhoto = Asset.fromModule(
  require('../assets/seed/dandelions.png'),
).uri;

/** The ground under every screen: warm paper, sage and brass washes. */
export const paperGround = Asset.fromModule(
  require('../assets/background/paper-ground.png'),
).uri;
