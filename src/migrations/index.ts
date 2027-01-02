import * as migration_20250703_194534_init from "./20250703_194534_init"
import * as migration_20250705_042423_volume_update from "./20250705_042423_volume_update"
import * as migration_20250705_185916_add_media_access_control from "./20250705_185916_add_media_access_control"
import * as migration_20250705_213213_remove_unused_volume_relation from "./20250705_213213_remove_unused_volume_relation"
import * as migration_20250707_010714_remove_posts from "./20250707_010714_remove_posts"
import * as migration_20250708_020740_update_payload from "./20250708_020740_update_payload"
import * as migration_20250708_042411_update_media_image_sizes from "./20250708_042411_update_media_image_sizes"
import * as migration_20250708_212941_remove_medium_compat_size from "./20250708_212941_remove_medium_compat_size"
import * as migration_20250726_210541_implement_webhooks from "./20250726_210541_implement_webhooks"
import * as migration_20260109_081334_upgrade_payload_3_70_0 from "./20260109_081334_upgrade_payload_3_70_0"
import * as migration_20260110_021152_discord_header_button from "./20260110_021152_discord_header_button"
import * as migration_20260111_055750_slug_field_update from "./20260111_055750_slug_field_update"
import * as migration_20260117_020339_footnotes from "./20260117_020339_footnotes"
import * as migration_20260217_013724_header_footer_redesign from "./20260217_013724_header_footer_redesign"
import * as migration_20260303_233515_auto_generate_volume_title from "./20260303_233515_auto_generate_volume_title"
import * as migration_20260304_215356_feature_authors from "./20260304_215356_feature_authors"
import * as migration_20260305_050800_action_button_needed_more_migrations from "./20260305_050800_action_button_needed_more_migrations"
import * as migration_20260307_014204_enable_math_rendering from "./20260307_014204_enable_math_rendering"
import * as migration_20260307_192044_add_topics_to_articles from "./20260307_192044_add_topics_to_articles"
import * as migration_20260310_030303_update_volume_slugField from "./20260310_030303_update_volume_slugField"
import * as migration_20260311_160239_rename_Users_role_user_to_member from "./20260311_160239_rename_Users_role_user_to_member"
import * as migration_20260316_072557_add_blurdataurl from "./20260316_072557_add_blurdataurl"
import * as migration_20260317_033620_add_collections_again_thanks_esp from "./20260317_033620_add_collections_again_thanks_esp"
import * as migration_20260318_125059_revert_volume_autogen from "./20260318_125059_revert_volume_autogen"
import * as migration_20260318_152547_use_populate_authors_duh from "./20260318_152547_use_populate_authors_duh"
import * as migration_20260318_172936_topics_views from "./20260318_172936_topics_views"
import * as migration_20260321_165911_add_copyright_to_footer_global from "./20260321_165911_add_copyright_to_footer_global"
import * as migration_20260323_024225_add_showByline_to_admin from "./20260323_024225_add_showByline_to_admin"
import * as migration_20260323_043247_add_seo_to_topics from "./20260323_043247_add_seo_to_topics"
import * as migration_20260326_061304_add_social_links_component_to_footer from "./20260326_061304_add_social_links_component_to_footer"
import * as migration_20260326_115012_header_actions_array from "./20260326_115012_header_actions_array"
import * as migration_20260424_022531_add_timeline_block from "./20260424_022531_add_timeline_block"
import * as migration_20260430_004324_add_contributors_block from "./20260430_004324_add_contributors_block"
import * as migration_20260504_065125_add_narration_to_articles from "./20260504_065125_add_narration_to_articles"
import * as migration_20260510_190018_virtualize_populatedAuthors from "./20260510_190018_virtualize_populatedAuthors"
import * as migration_20260512_232738_add_recommendation_algorithm from "./20260512_232738_add_recommendation_algorithm"
import * as migration_20260515_044418_add_search_plugin from "./20260515_044418_add_search_plugin"
import * as migration_20260606_003324_add_interactive_map from "./20260606_003324_add_interactive_map"
import * as migration_20260615_100916_add_newsletter from "./20260615_100916_add_newsletter"
import * as migration_20260616_021403_add_map_assets_prefix from "./20260616_021403_add_map_assets_prefix"
import * as migration_20260715_214854_migrate_role_to_roles from "./20260715_214854_migrate_role_to_roles"
import * as migration_20260804_004633_add_layouts_8_10 from "./20260804_004633_add_layouts_8_10"
import * as migration_20260814_230024_add_merch_collection from "./20260814_230024_add_merch_collection"
import * as migration_20260923_020840_bump_payload_3_90 from "./20260923_020840_bump_payload_3_90"
import * as migration_20260927_050926_add_substack_syndication from "./20260927_050926_add_substack_syndication"
import * as migration_20260928_111332_add_site_settings from "./20260928_111332_add_site_settings"
import * as migration_20260928_115534_interactives from "./20260928_115534_interactives"
import * as migration_20260928_123759_add_table_of_contents from "./20260928_123759_add_table_of_contents"
import * as migration_20260929_170519_add_table_of_contents_experiment from "./20260929_170519_add_table_of_contents_experiment"
import * as migration_20261006_025343_add_storage_object_key from "./20261006_025343_add_storage_object_key"
import * as migration_20261007_150906_add_user_public_profile from "./20261007_150906_add_user_public_profile"
import * as migration_20261008_005532_add_media_unsplash_id from "./20261008_005532_add_media_unsplash_id"
import * as migration_20261009_022245_links_onto_link2 from "./20261009_022245_links_onto_link2"
import * as migration_20261009_032243_hero_links_default_button from "./20261009_032243_hero_links_default_button"
import * as migration_20261009_040730_add_ticker_and_integrations from "./20261009_040730_add_ticker_and_integrations"
import * as migration_20261009_080507_add_docs from "./20261009_080507_add_docs"
import * as migration_20261011_004029_add_newsletter_global from "./20261011_004029_add_newsletter_global"
import * as migration_20261011_013150_add_docs_layout_fields from "./20261011_013150_add_docs_layout_fields"
import * as migration_20261011_023346_add_docs_tour from "./20261011_023346_add_docs_tour"
import * as migration_20261011_031222_ticker_on_header from "./20261011_031222_ticker_on_header"
import * as migration_20261011_074819_add_docs_notifications_tours_experiments from "./20261011_074819_add_docs_notifications_tours_experiments"
import * as migration_20261011_100351_add_sso from "./20261011_100351_add_sso"
import * as migration_20261012_001519_ticker_upcoming_hours from "./20261012_001519_ticker_upcoming_hours"
import * as migration_20261012_011225_feeds_list_block from "./20261012_011225_feeds_list_block"
import * as migration_20261013_045838_add_plugins_global from "./20261013_045838_add_plugins_global"
import * as migration_20261013_220247_comments from "./20261013_220247_comments"
import * as migration_20261014_182013_achievements from "./20261014_182013_achievements"
import * as migration_20261017_181523_docs_sections from "./20261017_181523_docs_sections"
import * as migration_20261021_011206_docs_tree from "./20261021_011206_docs_tree"
import * as migration_20261109_234427_add_article_substack_url from "./20261109_234427_add_article_substack_url"
import * as migration_20261110_063538_ticker_substack from "./20261110_063538_ticker_substack"
import * as migration_20261110_082331_ticker_substack_types from "./20261110_082331_ticker_substack_types"
import * as migration_20261111_000420_article_content_updated_at from "./20261111_000420_article_content_updated_at"
import * as migration_20261113_041133_whip_counts from "./20261113_041133_whip_counts"
import * as migration_20261113_061907_whip_counts_auto_publish from "./20261113_061907_whip_counts_auto_publish"
import * as migration_20261114_003655_interactives_whip_count from "./20261114_003655_interactives_whip_count"
import * as migration_20261114_055741_comments_redesign from "./20261114_055741_comments_redesign"
import * as migration_20261114_171352_reading_history from "./20261114_171352_reading_history"
import * as migration_20261114_172255_add_article_views from "./20261114_172255_add_article_views"
import * as migration_20261122_225750_shorten_long_constraint_names from "./20261122_225750_shorten_long_constraint_names"
import * as migration_20261122_235342_untick_generate_slug from "./20261122_235342_untick_generate_slug"
import * as migration_20261129_040231_topic_asides from "./20261129_040231_topic_asides"
import * as migration_20261129_040631_site_pages from "./20261129_040631_site_pages"
import * as migration_20261201_214919_topic_custom_aside from "./20261201_214919_topic_custom_aside"
import * as migration_20261215_194003_invites from "./20261215_194003_invites"
import * as migration_20261215_204110_newsreel_experiment from "./20261215_204110_newsreel_experiment"
import * as migration_20261215_235623_notification_inbox from "./20261215_235623_notification_inbox"
import * as migration_20261216_234425_volume_cover_and_creator from "./20261216_234425_volume_cover_and_creator"
import * as migration_20261217_072604_add_trash from "./20261217_072604_add_trash"
import * as migration_20261217_080659_page_transitions_experiment from "./20261217_080659_page_transitions_experiment"
import * as migration_20261217_204116_remove_feeds_list_block from "./20261217_204116_remove_feeds_list_block"
import * as migration_20261217_232639_redirect_any_routed_collection from "./20261217_232639_redirect_any_routed_collection"
import * as migration_20261218_010248_docs_repo_author from "./20261218_010248_docs_repo_author"
import * as migration_20261219_205104_article_views_unique_index from "./20261219_205104_article_views_unique_index"
import * as migration_20261220_060749_staff_dashboard_experiment from "./20261220_060749_staff_dashboard_experiment"
import * as migration_20261223_074443_article_flags from "./20261223_074443_article_flags"
import * as migration_20261224_001817_article_flag_answers from "./20261224_001817_article_flag_answers"
import * as migration_20261224_013534_article_flag_messages from "./20261224_013534_article_flag_messages"
import * as migration_20261224_020730_likes from "./20261224_020730_likes"
import * as migration_20261224_032042_article_likes_choices from "./20261224_032042_article_likes_choices"
import * as migration_20261224_073401_rename_article_flags_to_suggestions from "./20261224_073401_rename_article_flags_to_suggestions"
import * as migration_20261224_081017_newsletter_popup_experiment from "./20261224_081017_newsletter_popup_experiment"
import * as migration_20261228_000018_card_background from "./20261228_000018_card_background"
import * as migration_20261228_004849_special_cards from "./20261228_004849_special_cards"
import * as migration_20261229_004439_card_role from "./20261229_004439_card_role"
import * as migration_20261229_083500_card_pieces from "./20261229_083500_card_pieces"
import * as migration_20261229_224237_settings_tabs from "./20261229_224237_settings_tabs"
import * as migration_20261230_010601_card_designer from "./20261230_010601_card_designer"
import * as migration_20261231_223649_site_name from "./20261231_223649_site_name"
import * as migration_20270101_033101_read_details from "./20270101_033101_read_details"
import * as migration_20270101_061500_owned_pieces from "./20270101_061500_owned_pieces"
import * as migration_20270101_061600_remove_special_cards from "./20270101_061600_remove_special_cards"
import * as migration_20270101_061700_achievements_give_pieces from "./20270101_061700_achievements_give_pieces"
import * as migration_20270101_070323_campaigns from "./20270101_070323_campaigns"
import * as migration_20270101_074148_campaign_block from "./20270101_074148_campaign_block"
import * as migration_20270101_074443_reading_achievements from "./20270101_074443_reading_achievements"

export const migrations = [
  {
    up: migration_20250703_194534_init.up,
    down: migration_20250703_194534_init.down,
    name: "20250703_194534_init",
  },
  {
    up: migration_20250705_042423_volume_update.up,
    down: migration_20250705_042423_volume_update.down,
    name: "20250705_042423_volume_update",
  },
  {
    up: migration_20250705_185916_add_media_access_control.up,
    down: migration_20250705_185916_add_media_access_control.down,
    name: "20250705_185916_add_media_access_control",
  },
  {
    up: migration_20250705_213213_remove_unused_volume_relation.up,
    down: migration_20250705_213213_remove_unused_volume_relation.down,
    name: "20250705_213213_remove_unused_volume_relation",
  },
  {
    up: migration_20250707_010714_remove_posts.up,
    down: migration_20250707_010714_remove_posts.down,
    name: "20250707_010714_remove_posts",
  },
  {
    up: migration_20250708_020740_update_payload.up,
    down: migration_20250708_020740_update_payload.down,
    name: "20250708_020740_update_payload",
  },
  {
    up: migration_20250708_042411_update_media_image_sizes.up,
    down: migration_20250708_042411_update_media_image_sizes.down,
    name: "20250708_042411_update_media_image_sizes",
  },
  {
    up: migration_20250708_212941_remove_medium_compat_size.up,
    down: migration_20250708_212941_remove_medium_compat_size.down,
    name: "20250708_212941_remove_medium_compat_size",
  },
  {
    up: migration_20250726_210541_implement_webhooks.up,
    down: migration_20250726_210541_implement_webhooks.down,
    name: "20250726_210541_implement_webhooks",
  },
  {
    up: migration_20260109_081334_upgrade_payload_3_70_0.up,
    down: migration_20260109_081334_upgrade_payload_3_70_0.down,
    name: "20260109_081334_upgrade_payload_3_70_0",
  },
  {
    up: migration_20260110_021152_discord_header_button.up,
    down: migration_20260110_021152_discord_header_button.down,
    name: "20260110_021152_discord_header_button",
  },
  {
    up: migration_20260111_055750_slug_field_update.up,
    down: migration_20260111_055750_slug_field_update.down,
    name: "20260111_055750_slug_field_update",
  },
  {
    up: migration_20260117_020339_footnotes.up,
    down: migration_20260117_020339_footnotes.down,
    name: "20260117_020339_footnotes",
  },
  {
    up: migration_20260217_013724_header_footer_redesign.up,
    down: migration_20260217_013724_header_footer_redesign.down,
    name: "20260217_013724_header_footer_redesign",
  },
  {
    up: migration_20260303_233515_auto_generate_volume_title.up,
    down: migration_20260303_233515_auto_generate_volume_title.down,
    name: "20260303_233515_auto_generate_volume_title",
  },
  {
    up: migration_20260304_215356_feature_authors.up,
    down: migration_20260304_215356_feature_authors.down,
    name: "20260304_215356_feature_authors",
  },
  {
    up: migration_20260305_050800_action_button_needed_more_migrations.up,
    down: migration_20260305_050800_action_button_needed_more_migrations.down,
    name: "20260305_050800_action_button_needed_more_migrations",
  },
  {
    up: migration_20260307_014204_enable_math_rendering.up,
    down: migration_20260307_014204_enable_math_rendering.down,
    name: "20260307_014204_enable_math_rendering",
  },
  {
    up: migration_20260307_192044_add_topics_to_articles.up,
    down: migration_20260307_192044_add_topics_to_articles.down,
    name: "20260307_192044_add_topics_to_articles",
  },
  {
    up: migration_20260310_030303_update_volume_slugField.up,
    down: migration_20260310_030303_update_volume_slugField.down,
    name: "20260310_030303_update_volume_slugField",
  },
  {
    up: migration_20260311_160239_rename_Users_role_user_to_member.up,
    down: migration_20260311_160239_rename_Users_role_user_to_member.down,
    name: "20260311_160239_rename_Users_role_user_to_member",
  },
  {
    up: migration_20260316_072557_add_blurdataurl.up,
    down: migration_20260316_072557_add_blurdataurl.down,
    name: "20260316_072557_add_blurdataurl",
  },
  {
    up: migration_20260317_033620_add_collections_again_thanks_esp.up,
    down: migration_20260317_033620_add_collections_again_thanks_esp.down,
    name: "20260317_033620_add_collections_again_thanks_esp",
  },
  {
    up: migration_20260318_125059_revert_volume_autogen.up,
    down: migration_20260318_125059_revert_volume_autogen.down,
    name: "20260318_125059_revert_volume_autogen",
  },
  {
    up: migration_20260318_152547_use_populate_authors_duh.up,
    down: migration_20260318_152547_use_populate_authors_duh.down,
    name: "20260318_152547_use_populate_authors_duh",
  },
  {
    up: migration_20260318_172936_topics_views.up,
    down: migration_20260318_172936_topics_views.down,
    name: "20260318_172936_topics_views",
  },
  {
    up: migration_20260321_165911_add_copyright_to_footer_global.up,
    down: migration_20260321_165911_add_copyright_to_footer_global.down,
    name: "20260321_165911_add_copyright_to_footer_global",
  },
  {
    up: migration_20260323_024225_add_showByline_to_admin.up,
    down: migration_20260323_024225_add_showByline_to_admin.down,
    name: "20260323_024225_add_showByline_to_admin",
  },
  {
    up: migration_20260323_043247_add_seo_to_topics.up,
    down: migration_20260323_043247_add_seo_to_topics.down,
    name: "20260323_043247_add_seo_to_topics",
  },
  {
    up: migration_20260326_061304_add_social_links_component_to_footer.up,
    down: migration_20260326_061304_add_social_links_component_to_footer.down,
    name: "20260326_061304_add_social_links_component_to_footer",
  },
  {
    up: migration_20260326_115012_header_actions_array.up,
    down: migration_20260326_115012_header_actions_array.down,
    name: "20260326_115012_header_actions_array",
  },
  {
    up: migration_20260424_022531_add_timeline_block.up,
    down: migration_20260424_022531_add_timeline_block.down,
    name: "20260424_022531_add_timeline_block",
  },
  {
    up: migration_20260430_004324_add_contributors_block.up,
    down: migration_20260430_004324_add_contributors_block.down,
    name: "20260430_004324_add_contributors_block",
  },
  {
    up: migration_20260504_065125_add_narration_to_articles.up,
    down: migration_20260504_065125_add_narration_to_articles.down,
    name: "20260504_065125_add_narration_to_articles",
  },
  {
    up: migration_20260510_190018_virtualize_populatedAuthors.up,
    down: migration_20260510_190018_virtualize_populatedAuthors.down,
    name: "20260510_190018_virtualize_populatedAuthors",
  },
  {
    up: migration_20260512_232738_add_recommendation_algorithm.up,
    down: migration_20260512_232738_add_recommendation_algorithm.down,
    name: "20260512_232738_add_recommendation_algorithm",
  },
  {
    up: migration_20260515_044418_add_search_plugin.up,
    down: migration_20260515_044418_add_search_plugin.down,
    name: "20260515_044418_add_search_plugin",
  },
  {
    up: migration_20260606_003324_add_interactive_map.up,
    down: migration_20260606_003324_add_interactive_map.down,
    name: "20260606_003324_add_interactive_map",
  },
  {
    up: migration_20260615_100916_add_newsletter.up,
    down: migration_20260615_100916_add_newsletter.down,
    name: "20260615_100916_add_newsletter",
  },
  {
    up: migration_20260616_021403_add_map_assets_prefix.up,
    down: migration_20260616_021403_add_map_assets_prefix.down,
    name: "20260616_021403_add_map_assets_prefix",
  },
  {
    up: migration_20260715_214854_migrate_role_to_roles.up,
    down: migration_20260715_214854_migrate_role_to_roles.down,
    name: "20260715_214854_migrate_role_to_roles",
  },
  {
    up: migration_20260804_004633_add_layouts_8_10.up,
    down: migration_20260804_004633_add_layouts_8_10.down,
    name: "20260804_004633_add_layouts_8_10",
  },
  {
    up: migration_20260814_230024_add_merch_collection.up,
    down: migration_20260814_230024_add_merch_collection.down,
    name: "20260814_230024_add_merch_collection",
  },
  {
    up: migration_20260923_020840_bump_payload_3_90.up,
    down: migration_20260923_020840_bump_payload_3_90.down,
    name: "20260923_020840_bump_payload_3_90",
  },
  {
    up: migration_20260927_050926_add_substack_syndication.up,
    down: migration_20260927_050926_add_substack_syndication.down,
    name: "20260927_050926_add_substack_syndication",
  },
  {
    up: migration_20260928_111332_add_site_settings.up,
    down: migration_20260928_111332_add_site_settings.down,
    name: "20260928_111332_add_site_settings",
  },
  {
    up: migration_20260928_115534_interactives.up,
    down: migration_20260928_115534_interactives.down,
    name: "20260928_115534_interactives",
  },
  {
    up: migration_20260928_123759_add_table_of_contents.up,
    down: migration_20260928_123759_add_table_of_contents.down,
    name: "20260928_123759_add_table_of_contents",
  },
  {
    up: migration_20260929_170519_add_table_of_contents_experiment.up,
    down: migration_20260929_170519_add_table_of_contents_experiment.down,
    name: "20260929_170519_add_table_of_contents_experiment",
  },
  {
    up: migration_20261006_025343_add_storage_object_key.up,
    down: migration_20261006_025343_add_storage_object_key.down,
    name: "20261006_025343_add_storage_object_key",
  },
  {
    up: migration_20261007_150906_add_user_public_profile.up,
    down: migration_20261007_150906_add_user_public_profile.down,
    name: "20261007_150906_add_user_public_profile",
  },
  {
    up: migration_20261008_005532_add_media_unsplash_id.up,
    down: migration_20261008_005532_add_media_unsplash_id.down,
    name: "20261008_005532_add_media_unsplash_id",
  },
  {
    up: migration_20261009_022245_links_onto_link2.up,
    down: migration_20261009_022245_links_onto_link2.down,
    name: "20261009_022245_links_onto_link2",
  },
  {
    up: migration_20261009_032243_hero_links_default_button.up,
    down: migration_20261009_032243_hero_links_default_button.down,
    name: "20261009_032243_hero_links_default_button",
  },
  {
    up: migration_20261009_040730_add_ticker_and_integrations.up,
    down: migration_20261009_040730_add_ticker_and_integrations.down,
    name: "20261009_040730_add_ticker_and_integrations",
  },
  {
    up: migration_20261009_080507_add_docs.up,
    down: migration_20261009_080507_add_docs.down,
    name: "20261009_080507_add_docs",
  },
  {
    up: migration_20261011_004029_add_newsletter_global.up,
    down: migration_20261011_004029_add_newsletter_global.down,
    name: "20261011_004029_add_newsletter_global",
  },
  {
    up: migration_20261011_013150_add_docs_layout_fields.up,
    down: migration_20261011_013150_add_docs_layout_fields.down,
    name: "20261011_013150_add_docs_layout_fields",
  },
  {
    up: migration_20261011_023346_add_docs_tour.up,
    down: migration_20261011_023346_add_docs_tour.down,
    name: "20261011_023346_add_docs_tour",
  },
  {
    up: migration_20261011_031222_ticker_on_header.up,
    down: migration_20261011_031222_ticker_on_header.down,
    name: "20261011_031222_ticker_on_header",
  },
  {
    up: migration_20261011_074819_add_docs_notifications_tours_experiments.up,
    down: migration_20261011_074819_add_docs_notifications_tours_experiments.down,
    name: "20261011_074819_add_docs_notifications_tours_experiments",
  },
  {
    up: migration_20261011_100351_add_sso.up,
    down: migration_20261011_100351_add_sso.down,
    name: "20261011_100351_add_sso",
  },
  {
    up: migration_20261012_001519_ticker_upcoming_hours.up,
    down: migration_20261012_001519_ticker_upcoming_hours.down,
    name: "20261012_001519_ticker_upcoming_hours",
  },
  {
    up: migration_20261012_011225_feeds_list_block.up,
    down: migration_20261012_011225_feeds_list_block.down,
    name: "20261012_011225_feeds_list_block",
  },
  {
    up: migration_20261013_045838_add_plugins_global.up,
    down: migration_20261013_045838_add_plugins_global.down,
    name: "20261013_045838_add_plugins_global",
  },
  {
    up: migration_20261013_220247_comments.up,
    down: migration_20261013_220247_comments.down,
    name: "20261013_220247_comments",
  },
  {
    up: migration_20261014_182013_achievements.up,
    down: migration_20261014_182013_achievements.down,
    name: "20261014_182013_achievements",
  },
  {
    up: migration_20261017_181523_docs_sections.up,
    down: migration_20261017_181523_docs_sections.down,
    name: "20261017_181523_docs_sections",
  },
  {
    up: migration_20261021_011206_docs_tree.up,
    down: migration_20261021_011206_docs_tree.down,
    name: "20261021_011206_docs_tree",
  },
  {
    up: migration_20261109_234427_add_article_substack_url.up,
    down: migration_20261109_234427_add_article_substack_url.down,
    name: "20261109_234427_add_article_substack_url",
  },
  {
    up: migration_20261110_063538_ticker_substack.up,
    down: migration_20261110_063538_ticker_substack.down,
    name: "20261110_063538_ticker_substack",
  },
  {
    up: migration_20261110_082331_ticker_substack_types.up,
    down: migration_20261110_082331_ticker_substack_types.down,
    name: "20261110_082331_ticker_substack_types",
  },
  {
    up: migration_20261111_000420_article_content_updated_at.up,
    down: migration_20261111_000420_article_content_updated_at.down,
    name: "20261111_000420_article_content_updated_at",
  },
  {
    up: migration_20261113_041133_whip_counts.up,
    down: migration_20261113_041133_whip_counts.down,
    name: "20261113_041133_whip_counts",
  },
  {
    up: migration_20261113_061907_whip_counts_auto_publish.up,
    down: migration_20261113_061907_whip_counts_auto_publish.down,
    name: "20261113_061907_whip_counts_auto_publish",
  },
  {
    up: migration_20261114_003655_interactives_whip_count.up,
    down: migration_20261114_003655_interactives_whip_count.down,
    name: "20261114_003655_interactives_whip_count",
  },
  {
    up: migration_20261114_055741_comments_redesign.up,
    down: migration_20261114_055741_comments_redesign.down,
    name: "20261114_055741_comments_redesign",
  },
  {
    up: migration_20261114_171352_reading_history.up,
    down: migration_20261114_171352_reading_history.down,
    name: "20261114_171352_reading_history",
  },
  {
    up: migration_20261114_172255_add_article_views.up,
    down: migration_20261114_172255_add_article_views.down,
    name: "20261114_172255_add_article_views",
  },
  {
    up: migration_20261122_225750_shorten_long_constraint_names.up,
    down: migration_20261122_225750_shorten_long_constraint_names.down,
    name: "20261122_225750_shorten_long_constraint_names",
  },
  {
    up: migration_20261122_235342_untick_generate_slug.up,
    down: migration_20261122_235342_untick_generate_slug.down,
    name: "20261122_235342_untick_generate_slug",
  },
  {
    up: migration_20261129_040231_topic_asides.up,
    down: migration_20261129_040231_topic_asides.down,
    name: "20261129_040231_topic_asides",
  },
  {
    up: migration_20261129_040631_site_pages.up,
    down: migration_20261129_040631_site_pages.down,
    name: "20261129_040631_site_pages",
  },
  {
    up: migration_20261201_214919_topic_custom_aside.up,
    down: migration_20261201_214919_topic_custom_aside.down,
    name: "20261201_214919_topic_custom_aside",
  },
  {
    up: migration_20261215_194003_invites.up,
    down: migration_20261215_194003_invites.down,
    name: "20261215_194003_invites",
  },
  {
    up: migration_20261215_204110_newsreel_experiment.up,
    down: migration_20261215_204110_newsreel_experiment.down,
    name: "20261215_204110_newsreel_experiment",
  },
  {
    up: migration_20261215_235623_notification_inbox.up,
    down: migration_20261215_235623_notification_inbox.down,
    name: "20261215_235623_notification_inbox",
  },
  {
    up: migration_20261216_234425_volume_cover_and_creator.up,
    down: migration_20261216_234425_volume_cover_and_creator.down,
    name: "20261216_234425_volume_cover_and_creator",
  },
  {
    up: migration_20261217_072604_add_trash.up,
    down: migration_20261217_072604_add_trash.down,
    name: "20261217_072604_add_trash",
  },
  {
    up: migration_20261217_080659_page_transitions_experiment.up,
    down: migration_20261217_080659_page_transitions_experiment.down,
    name: "20261217_080659_page_transitions_experiment",
  },
  {
    up: migration_20261217_204116_remove_feeds_list_block.up,
    down: migration_20261217_204116_remove_feeds_list_block.down,
    name: "20261217_204116_remove_feeds_list_block",
  },
  {
    up: migration_20261217_232639_redirect_any_routed_collection.up,
    down: migration_20261217_232639_redirect_any_routed_collection.down,
    name: "20261217_232639_redirect_any_routed_collection",
  },
  {
    up: migration_20261218_010248_docs_repo_author.up,
    down: migration_20261218_010248_docs_repo_author.down,
    name: "20261218_010248_docs_repo_author",
  },
  {
    up: migration_20261219_205104_article_views_unique_index.up,
    down: migration_20261219_205104_article_views_unique_index.down,
    name: "20261219_205104_article_views_unique_index",
  },
  {
    up: migration_20261220_060749_staff_dashboard_experiment.up,
    down: migration_20261220_060749_staff_dashboard_experiment.down,
    name: "20261220_060749_staff_dashboard_experiment",
  },
  {
    up: migration_20261223_074443_article_flags.up,
    down: migration_20261223_074443_article_flags.down,
    name: "20261223_074443_article_flags",
  },
  {
    up: migration_20261224_001817_article_flag_answers.up,
    down: migration_20261224_001817_article_flag_answers.down,
    name: "20261224_001817_article_flag_answers",
  },
  {
    up: migration_20261224_013534_article_flag_messages.up,
    down: migration_20261224_013534_article_flag_messages.down,
    name: "20261224_013534_article_flag_messages",
  },
  {
    up: migration_20261224_020730_likes.up,
    down: migration_20261224_020730_likes.down,
    name: "20261224_020730_likes",
  },
  {
    up: migration_20261224_032042_article_likes_choices.up,
    down: migration_20261224_032042_article_likes_choices.down,
    name: "20261224_032042_article_likes_choices",
  },
  {
    up: migration_20261224_073401_rename_article_flags_to_suggestions.up,
    down: migration_20261224_073401_rename_article_flags_to_suggestions.down,
    name: "20261224_073401_rename_article_flags_to_suggestions",
  },
  {
    up: migration_20261224_081017_newsletter_popup_experiment.up,
    down: migration_20261224_081017_newsletter_popup_experiment.down,
    name: "20261224_081017_newsletter_popup_experiment",
  },
  {
    up: migration_20261228_000018_card_background.up,
    down: migration_20261228_000018_card_background.down,
    name: "20261228_000018_card_background",
  },
  {
    up: migration_20261228_004849_special_cards.up,
    down: migration_20261228_004849_special_cards.down,
    name: "20261228_004849_special_cards",
  },
  {
    up: migration_20261229_004439_card_role.up,
    down: migration_20261229_004439_card_role.down,
    name: "20261229_004439_card_role",
  },
  {
    up: migration_20261229_083500_card_pieces.up,
    down: migration_20261229_083500_card_pieces.down,
    name: "20261229_083500_card_pieces",
  },
  {
    up: migration_20261229_224237_settings_tabs.up,
    down: migration_20261229_224237_settings_tabs.down,
    name: "20261229_224237_settings_tabs",
  },
  {
    up: migration_20261230_010601_card_designer.up,
    down: migration_20261230_010601_card_designer.down,
    name: "20261230_010601_card_designer",
  },
  {
    up: migration_20261231_223649_site_name.up,
    down: migration_20261231_223649_site_name.down,
    name: "20261231_223649_site_name",
  },
  {
    up: migration_20270101_033101_read_details.up,
    down: migration_20270101_033101_read_details.down,
    name: "20270101_033101_read_details",
  },
  {
    up: migration_20270101_061500_owned_pieces.up,
    down: migration_20270101_061500_owned_pieces.down,
    name: "20270101_061500_owned_pieces",
  },
  {
    up: migration_20270101_061600_remove_special_cards.up,
    down: migration_20270101_061600_remove_special_cards.down,
    name: "20270101_061600_remove_special_cards",
  },
  {
    up: migration_20270101_061700_achievements_give_pieces.up,
    down: migration_20270101_061700_achievements_give_pieces.down,
    name: "20270101_061700_achievements_give_pieces",
  },
  {
    up: migration_20270101_070323_campaigns.up,
    down: migration_20270101_070323_campaigns.down,
    name: "20270101_070323_campaigns",
  },
  {
    up: migration_20270101_074148_campaign_block.up,
    down: migration_20270101_074148_campaign_block.down,
    name: "20270101_074148_campaign_block",
  },
  {
    up: migration_20270101_074443_reading_achievements.up,
    down: migration_20270101_074443_reading_achievements.down,
    name: "20270101_074443_reading_achievements",
  },
]
