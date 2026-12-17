import { useCallback, type ReactNode } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";

import { registerTourTarget, type TourTargetNode } from "./onboarding-store";

type Props = {
  /** Chave usada no registro de tours (constants/onboarding-tours.ts). */
  id: string;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
};

/** Marca um componente real da interface como alvo do tutorial. Não altera o visual. */
export function TourTarget({ id, children, style }: Props) {
  const setRef = useCallback((view: TourTargetNode | null) => registerTourTarget(id, view), [id]);
  return (
    <View ref={setRef} collapsable={false} testID={`tour-${id}`} style={style}>
      {children}
    </View>
  );
}
