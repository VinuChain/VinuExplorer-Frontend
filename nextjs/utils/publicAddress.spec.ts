import { describe, expect, it } from 'vitest';

import isPublicAddress from './publicAddress';

describe('isPublicAddress()', () => {
  it.each([
    '1.1.1.1', '9.255.255.255', '11.0.0.0', '100.63.255.255', '100.128.0.0', '126.255.255.255', '128.0.0.0', '169.253.255.255', '169.255.0.0',
    '172.15.255.255', '172.32.0.0', '192.167.255.255', '192.169.0.0', '198.17.255.255', '198.20.0.0', '223.255.255.255',
    '2606:4700:4700::1111', '2a00:1450:4001:800::200e', '2001:200::1', '2001:4860:4860::8888',
  ])('accepts the public address %s', (address) => {
    expect(isPublicAddress(address)).toBe(true);
  });

  it.each([
    [ 'this network', '0.0.0.0' ],
    [ 'this network', '0.255.255.255' ],
    [ 'private', '10.0.0.1' ],
    [ 'private', '10.255.255.255' ],
    [ 'private', '172.16.0.1' ],
    [ 'private', '172.31.255.255' ],
    [ 'private', '192.168.1.1' ],
    [ 'private', '192.168.255.255' ],
    [ 'carrier NAT', '100.64.0.1' ],
    [ 'carrier NAT', '100.127.255.255' ],
    [ 'loopback', '127.0.0.1' ],
    [ 'loopback', '127.255.255.255' ],
    [ 'link-local', '169.254.169.254' ],
    [ 'protocol assignments', '192.0.0.8' ],
    [ 'documentation', '192.0.2.1' ],
    [ 'documentation', '198.51.100.1' ],
    [ 'documentation', '203.0.113.1' ],
    [ '6to4 relay', '192.88.99.1' ],
    [ 'benchmark', '198.19.255.255' ],
    [ 'multicast', '224.0.0.1' ],
    [ 'multicast', '239.255.255.250' ],
    [ 'reserved', '240.0.0.1' ],
    [ 'broadcast', '255.255.255.255' ],
    [ 'unspecified', '::' ],
    [ 'loopback', '::1' ],
    [ 'private', 'fd00:ec2::254' ],
    [ 'link-local', 'fe80::1' ],
    [ 'zoned link-local', 'fe80::1%eth0' ],
    [ 'zoned', '2606:4700:4700::1111%eth0' ],
    [ 'site-local', 'fec0::1' ],
    [ 'multicast', 'ff02::1' ],
    [ 'discard', '100::1' ],
    [ 'documentation', '2001:db8::1' ],
    [ 'documentation', '3fff::1' ],
    [ 'Teredo', '2001:0:4136:e378:8000:63bf:3fff:fdd2' ],
    [ 'ORCHID', '2001:20::1' ],
    [ '6to4', '2002:7f00:1::' ],
    [ 'NAT64', '64:ff9b::7f00:1' ],
    [ 'local NAT64', '64:ff9b:1::7f00:1' ],
    [ 'mapped private IPv4', '::ffff:10.0.0.1' ],
    [ 'mapped private IPv4 in hex', '::ffff:7f00:1' ],
    [ 'mapped public IPv4', '::ffff:1.1.1.1' ],
    [ 'compatible IPv4', '::127.0.0.1' ],
  ])('refuses the %s address %s', (_kind, address) => {
    expect(isPublicAddress(address)).toBe(false);
  });

  it.each([ '', 'localhost', '127.1', '2130706433', '0x7f.0.0.1', '[::1]', '1.1.1.1:80' ])('refuses "%s", which is not an address', (value) => {
    expect(isPublicAddress(value)).toBe(false);
  });
});
