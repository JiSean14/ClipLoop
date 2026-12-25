import { Clapperboard, Timer } from 'lucide-react-native';
import { ScrollView, StyleSheet, View } from 'react-native';

import { notConnected } from '@/account/not-connected';
import { Button } from '@/components/button';
import { Card, CardRow } from '@/components/card';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';

/** Prices are left out: the real ones come from the stores. */
export default function Minutes() {
  return (
    <Screen title="Minutes">
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.balance}>
          <ThemedText type="title">No limit</ThemedText>
          <ThemedText themeColor="textSecondary" style={styles.centered}>
            Minutes are not counted in this test version.
          </ThemedText>
        </View>
        <Card>
          <ThemedText type="subtitle">Unlimited</ThemedText>
          <ThemedText themeColor="textSecondary">No limit, no ads</ThemedText>
          <Button label="Yearly" onPress={notConnected} />
          <Button look="second" label="Monthly" onPress={notConnected} />
          <ThemedText type="small" themeColor="textSecondary">
            Renews automatically until you cancel in your store settings.
          </ThemedText>
        </Card>
        <Card>
          <CardRow icon={Timer} label="60-minute pack" detail="Never expires" onPress={notConnected} />
          <CardRow icon={Clapperboard} label="Watch an ad" detail="+3 min" onPress={notConnected} />
        </Card>
        <Button look="plain" label="Restore purchases" onPress={notConnected} />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: Spacing.three, gap: Spacing.three },
  balance: { alignItems: 'center', paddingVertical: Spacing.three },
  centered: { textAlign: 'center' },
});
