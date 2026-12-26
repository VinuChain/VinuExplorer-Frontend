import { BlockList, isIPv4, isIPv6 } from 'net';

// Special-purpose ranges, see https://www.iana.org/assignments/iana-ipv4-special-registry
const NON_PUBLIC_IPV4: Array<[ string, number ]> = [
  [ '0.0.0.0', 8 ], // this network
  [ '10.0.0.0', 8 ], // private
  [ '100.64.0.0', 10 ], // carrier NAT
  [ '127.0.0.0', 8 ], // loopback
  [ '169.254.0.0', 16 ], // link-local
  [ '172.16.0.0', 12 ], // private
  [ '192.0.0.0', 24 ], // protocol assignments
  [ '192.0.2.0', 24 ], // documentation
  [ '192.88.99.0', 24 ], // 6to4 relays
  [ '192.168.0.0', 16 ], // private
  [ '198.18.0.0', 15 ], // benchmarks
  [ '198.51.100.0', 24 ], // documentation
  [ '203.0.113.0', 24 ], // documentation
  [ '224.0.0.0', 4 ], // multicast
  [ '240.0.0.0', 4 ], // reserved and broadcast
];

// Only 2000::/3 is public IPv6 space. That leaves out loopback, private, link-local and multicast addresses,
// NAT64 (64:ff9b::/96, 64:ff9b:1::/48) and IPv4 addresses written as IPv6 (::ffff:0:0/96, ::/96).
const PUBLIC_IPV6: [ string, number ] = [ '2000::', 3 ];

// Exceptions inside it, see https://www.iana.org/assignments/iana-ipv6-special-registry
const NON_PUBLIC_IPV6: Array<[ string, number ]> = [
  [ '2001::', 23 ], // protocol assignments, Teredo included
  [ '2001:db8::', 32 ], // documentation
  [ '2002::', 16 ], // 6to4
  [ '3fff::', 20 ], // documentation
];

const nonPublicIpv4 = new BlockList();
NON_PUBLIC_IPV4.forEach(([ net, prefix ]) => nonPublicIpv4.addSubnet(net, prefix, 'ipv4'));

const publicIpv6 = new BlockList();
publicIpv6.addSubnet(...PUBLIC_IPV6, 'ipv6');

const nonPublicIpv6 = new BlockList();
NON_PUBLIC_IPV6.forEach(([ net, prefix ]) => nonPublicIpv6.addSubnet(net, prefix, 'ipv6'));

export default function isPublicAddress(address: string): boolean {
  if (isIPv4(address)) {
    return !nonPublicIpv4.check(address, 'ipv4');
  }

  // "%" starts a zone, which only addresses of the local network have
  if (isIPv6(address) && !address.includes('%')) {
    return publicIpv6.check(address, 'ipv6') && !nonPublicIpv6.check(address, 'ipv6');
  }

  return false;
}
