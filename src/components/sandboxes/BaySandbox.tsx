import { Sandbox1FA, Sandbox1FB, Sandbox1FC } from './Floor1Sandboxes';
import { Sandbox2FA, Sandbox2FB, Sandbox2FC } from './Floor2Sandboxes';
import { Sandbox3FA, Sandbox3FB, Sandbox3FC } from './Floor3Sandboxes';
import { Sandbox4FA, Sandbox4FB, Sandbox4FC } from './Floor4Sandboxes';
import { Sandbox5FA, Sandbox5FB, Sandbox5FC } from './Floor5Sandboxes';
import { Sandbox6FA, Sandbox6FB, Sandbox6FC } from './Floor6Sandboxes';
import { Sandbox7FA, Sandbox7FB, Sandbox7FC } from './Floor7Sandboxes';
import { Sandbox8FA, Sandbox8FB, Sandbox8FC } from './Floor8Sandboxes';
import { Sandbox9FA, Sandbox9FB, Sandbox9FC } from './Floor9Sandboxes';

interface BaySandboxProps {
  bayId: string;
  p0: boolean;
  p1: boolean;
  p2: boolean;
  xrayId: string | null;
}

export function BaySandbox({ bayId, p0, p1, p2, xrayId }: BaySandboxProps) {
  const props = { p0, p1, p2, xrayId };
  switch (bayId) {
    case '1F-A':
      return <Sandbox1FA {...props} />;
    case '1F-B':
      return <Sandbox1FB {...props} />;
    case '1F-C':
      return <Sandbox1FC {...props} />;
    case '2F-A':
      return <Sandbox2FA {...props} />;
    case '2F-B':
      return <Sandbox2FB {...props} />;
    case '2F-C':
      return <Sandbox2FC {...props} />;
    case '3F-A':
      return <Sandbox3FA {...props} />;
    case '3F-B':
      return <Sandbox3FB {...props} />;
    case '3F-C':
      return <Sandbox3FC {...props} />;
    case '4F-A':
      return <Sandbox4FA {...props} />;
    case '4F-B':
      return <Sandbox4FB {...props} />;
    case '4F-C':
      return <Sandbox4FC {...props} />;
    case '5F-A':
      return <Sandbox5FA {...props} />;
    case '5F-B':
      return <Sandbox5FB {...props} />;
    case '5F-C':
      return <Sandbox5FC {...props} />;
    case '6F-A':
      return <Sandbox6FA {...props} />;
    case '6F-B':
      return <Sandbox6FB {...props} />;
    case '6F-C':
      return <Sandbox6FC {...props} />;
    case '7F-A':
      return <Sandbox7FA {...props} />;
    case '7F-B':
      return <Sandbox7FB {...props} />;
    case '7F-C':
      return <Sandbox7FC {...props} />;
    case '8F-A':
      return <Sandbox8FA {...props} />;
    case '8F-B':
      return <Sandbox8FB {...props} />;
    case '8F-C':
      return <Sandbox8FC {...props} />;
    case '9F-A':
      return <Sandbox9FA {...props} />;
    case '9F-B':
      return <Sandbox9FB {...props} />;
    case '9F-C':
      return <Sandbox9FC {...props} />;
    default:
      return null;
  }
}
