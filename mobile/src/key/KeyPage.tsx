import { useEffect, useState } from "react"
import { BackHandler, FlatList, Pressable, ScrollView, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { Chip, Chips, Input, TopBar } from "../cards/parts"
import { tick } from "../icons"
import type { Address, KeyRing, Model } from "../live/key"
import { useBottom } from "../screens/Reader"
import { useLook } from "../theme"
import { Button, Icon, Txt } from "../ui"
import { useKeyWords } from "./words"

const services = [
  { preset: "openrouter", name: "OpenRouter", baseUrl: "https://openrouter.ai/api/v1" },
  { preset: "vercel", name: "Vercel AI Gateway", baseUrl: "https://ai-gateway.vercel.sh/v1" },
  { preset: "openai", name: "OpenAI", baseUrl: "https://api.openai.com/v1" },
]

export const serviceName = (preset: string) => services.find(service => service.preset === preset)?.name

type Props = { keys: KeyRing; onClose: () => void }

export function KeyPage({ keys, onClose }: Props) {
  const words = useKeyWords()
  const { colors } = useLook()
  const bottom = useBottom()
  const [saved] = useState(keys.current)
  const [address, setAddress] = useState<Address>(() => (saved ? { preset: saved.preset, baseUrl: saved.baseUrl, key: saved.key } : { preset: "openrouter", baseUrl: services[0]!.baseUrl, key: "" }))
  const [connecting, setConnecting] = useState(false)
  const [problem, setProblem] = useState("")
  const [models, setModels] = useState<Model[] | null>(null)
  const custom = !serviceName(address.preset)
  const back = () => (models ? setModels(null) : onClose())

  useEffect(() => {
    const pressed = BackHandler.addEventListener("hardwareBackPress", () => (back(), true))
    return () => pressed.remove()
  })

  useEffect(() => {
    if (saved && !saved.model) void connect()
  }, [])

  const change = (fields: Partial<Address>) => {
    setAddress({ ...address, ...fields })
    setProblem("")
  }

  const connect = async () => {
    setConnecting(true)
    const found = await keys.models({ ...address, baseUrl: address.baseUrl.trim().replace(/\/+$/, ""), key: address.key.trim() })
    setConnecting(false)
    setProblem(found.problem ?? "")
    if (!found.problem) setModels(found.models)
  }

  const pick = ({ id, name }: Model) => {
    keys.save({ preset: address.preset, baseUrl: address.baseUrl.trim().replace(/\/+$/, ""), key: address.key.trim(), model: id, name })
    onClose()
  }

  const remove = () => {
    keys.save(null)
    onClose()
  }

  if (models) return <Models models={models} chosen={saved?.model} onPick={pick} onBack={back} />

  const box = { minHeight: 56, paddingHorizontal: 14, borderRadius: 10, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface } as const
  const field = { autoCapitalize: "none", autoCorrect: false, style: box } as const

  return (
    <View style={{ flex: 1, backgroundColor: colors.night, paddingBottom: bottom }}>
      <TopBar title={words.title} onBack={onClose} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, gap: 20 }}>
        <View style={{ gap: 6 }}>
          <Txt size={13} weight="medium" color={colors.second}>{words.service}</Txt>
          <Chips>
            {services.map(({ name, ...service }) => (
              <Chip key={service.preset} label={name} chosen={address.preset === service.preset} onPress={() => change(service)} />
            ))}
            <Chip label={words.custom} chosen={custom} onPress={() => change({ preset: "custom", baseUrl: "" })} />
          </Chips>
        </View>
        {custom ? (
          <View style={{ gap: 6 }}>
            <Txt size={13} weight="medium" color={colors.second}>{words.address}</Txt>
            <Input {...field} value={address.baseUrl} keyboardType="url" placeholder="https://example.com/v1" accessibilityLabel={words.address} onChangeText={baseUrl => change({ baseUrl })} />
          </View>
        ) : null}
        <View style={{ gap: 6 }}>
          <Txt size={13} weight="medium" color={colors.second}>{words.key}</Txt>
          <Input {...field} value={address.key} secureTextEntry placeholder={words.paste} accessibilityLabel={words.key} onChangeText={key => change({ key })} />
          <Txt size={13} color={colors.second}>{words.kept}</Txt>
        </View>
        {problem ? <Txt size={16}>{words.problems[problem] ?? words.problems.unknown}</Txt> : null}
        {saved ? <Button label={words.remove} kind="ghost" onPress={remove} style={{ alignSelf: "flex-start", marginStart: -16 }} /> : null}
      </ScrollView>
      <View style={{ padding: 12, borderTopWidth: 1, borderColor: colors.line }}>
        <Button label={connecting ? words.connecting : words.connect} disabled={connecting || !address.key.trim() || !address.baseUrl.trim()} onPress={connect} style={{ minHeight: 60 }} />
      </View>
    </View>
  )
}

function Models({ models, chosen, onPick, onBack }: { models: Model[]; chosen?: string; onPick: (model: Model) => void; onBack: () => void }) {
  const words = useKeyWords()
  const { colors } = useLook()
  const { bottom } = useSafeAreaInsets()
  const [wanted, setWanted] = useState("")
  const parts = wanted.toLowerCase().split(/\s+/)
  const shown = models.filter(({ id, name }) => parts.every(part => `${id} ${name}`.toLowerCase().includes(part)))

  return (
    <View style={{ flex: 1, backgroundColor: colors.night }}>
      <TopBar title={words.pick} onBack={onBack} />
      <Input
        value={wanted}
        onChangeText={setWanted}
        placeholder={words.search}
        accessibilityLabel={words.search}
        autoCapitalize="none"
        autoCorrect={false}
        style={{ minHeight: 48, marginHorizontal: 20, marginVertical: 8, paddingHorizontal: 14, borderRadius: 10, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface }}
      />
      <FlatList
        data={shown}
        keyExtractor={({ id }) => id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: bottom + 16 }}
        ListEmptyComponent={<Txt size={17} color={colors.second} style={{ paddingHorizontal: 20, paddingVertical: 12 }}>{words.noMatch}</Txt>}
        renderItem={({ item }) => (
          <Pressable accessibilityRole="radio" accessibilityState={{ checked: item.id === chosen }} onPress={() => onPick(item)} style={({ pressed }) => ({ minHeight: 60, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 20, paddingVertical: 8, backgroundColor: pressed ? colors.raised : "transparent" })}>
            <View style={{ flex: 1 }}>
              <Txt size={17} lines={1}>{item.name}</Txt>
              {item.name === item.id ? null : <Txt size={13} lines={1} color={colors.second}>{item.id}</Txt>}
            </View>
            {item.id === chosen ? <Icon path={tick} size={20} color={colors.blueText} /> : null}
          </Pressable>
        )}
      />
    </View>
  )
}
